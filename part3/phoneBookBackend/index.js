const express = require('express')
const morgan = require('morgan')
const Person = require('./models/person')

const app = express()

app.use(express.static('dist'))
app.use(express.json())
morgan.token('body', (request) => JSON.stringify(request.body))
app.use(morgan(':method :url :status :res[content-length] - :response-time ms :body'))

app.get('/api/persons', async (request, response, next) => {
  try {
    const persons = await Person.find({})
    response.json(persons)
  } catch (error) {
    next(error)
  }
})

app.get('/info', async (request, response, next) => {
  try {
    const count = await Person.countDocuments({})
    response.send(`
      <p>Phonebook has info for ${count} people</p>
      <p>${new Date()}</p>
    `)
  } catch (error) {
    next(error)
  }
})

app.get('/api/persons/:id', async (request, response, next) => {
  try {
    const person = await Person.findById(request.params.id)

    if (person) {
      response.json(person)
    } else {
      response.status(404).end()
    }
  } catch (error) {
    next(error)
  }
})

app.post('/api/persons', async (request, response, next) => {
  const body = request.body

  if (!body || !body.name || !body.number) {
    return response.status(400).json({ error: 'name or number missing' })
  }

  try {
    const existingPerson = await Person.findOne({ name: body.name })
    if (existingPerson) {
      return response.status(400).json({ error: 'name must be unique' })
    }

    const person = new Person({
      name: body.name,
      number: body.number,
      important: body.important || false,
    })
    const savedPerson = await person.save()
    response.json(savedPerson)
  } catch (error) {
    next(error)
  }
})

app.delete('/api/persons/:id', async (request, response, next) => {
  try {
    await Person.findByIdAndDelete(request.params.id)
    response.status(204).end()
  } catch (error) {
    next(error)
  }
})

app.put('/api/persons/:id', async (request, response, next) => {
  try {
    const updatedPerson = await Person.findByIdAndUpdate(
      request.params.id,
      request.body,
      { new: true, runValidators: true },
    )

    if (updatedPerson) {
      response.json(updatedPerson)
    } else {
      response.status(404).end()
    }
  } catch (error) {
    next(error)
  }
})

app.use((request, response) => {
  response.status(404).json({ error: 'unknown endpoint' })
})

const errorHandler = (error, request, response, next) => {
  if (response.headersSent) {
    return next(error)
  }

  if (error.name === 'CastError') {
    return response.status(400).json({ error: 'malformatted id' })
  }

  if (error.name === 'ValidationError') {
    return response.status(400).json({ error: error.message })
  }

  if (error.code === 11000) {
    return response.status(400).json({ error: 'name must be unique' })
  }

  console.error(error)
  response.status(500).json({ error: 'internal server error' })
}

app.use(errorHandler)

if (require.main === module) {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI environment variable is required')
    process.exitCode = 1
  } else {
    const mongoose = require('mongoose')

    mongoose.connect(process.env.MONGODB_URI)
      .then(() => {
        const PORT = process.env.PORT || 3001
        app.listen(PORT, () => {
          console.log(`Server running on port ${PORT}`)
        })
      })
      .catch(error => {
        console.error('error connecting to MongoDB:', error.message)
        process.exitCode = 1
      })
  }
}

module.exports = { app, Person }
