//import the http module for create server
require('dotenv').config()
const http = require('http')
const express = require('express')
const app = express()
//const cors = require('cors')<--
const Note = require('./models/note')

//middlewares:
//cross origin resource sharing. allow sharing in different ports. 5173 => 3001
//app.use(cors()) <--
//To make Express show static content,
//the page index.html and the JavaScript, etc., 
//it fetches, we need a built-in middleware from Express called static.
app.use(express.static('dist'))
//without json parser the body property would be undefined
app.use(express.json())

const requestLogger = (request, response, next) => {
    console.log('Method:', request.method)
    console.log('Path:  ', request.path)
    console.log('Body:  ', request.body)
    console.log('---')
    next()
}

app.use(requestLogger)

app.post('/api/notes', (request, response) => {
  const body = request.body

  if (!body.content) {
    return response.status(400).json({ error: 'content missing' })
  }

  const note = new Note({
    content: body.content,
    important: body.important || false,
  })

  note.save().then(savedNote => {
    response.json(savedNote)
  })
})

let notes = [
    {
        id: "1",
        content: "HTML is easy",
        important: true
    },
    {
        id: "2",
        content: "Browser can only execute javaScript",
        important: false 
    },
    {
        id: "3",
        content: "GET and POST are the most important methods of HTTP protocol",
        important: true
    },
    {
        id: "4",
        content: "this is ya boi jaymark",
        important: true
    }
]

//application variable to hold the server instance
const App = http.createServer((request, response) => {
    response.writeHead(200, {'Content-Type': 'application/json'})
    response.end(JSON.stringify(notes))
})

const unknownEndpoint = (request, response) => {
    response.status(404).send({error: 'unknown endpoint'})
}

//two routes:
//defines an event handler that is used to handle HTTP GET requests made to the application's / root
app.get('/', (request, response) => {
    response.send('<h1> Hello World!</h1>')
})
// get notes from backend index.js and connection to db 
app.get('/api/notes', (request, response) => {
    Note.find({}).then(notes => {
        response.send(notes)
    })
})
//defines an event handler that handles HTTP GET requests made to the notes path of the application
app.get('/api/notes/:id', (request, response, next) => {
  Note.findById(request.params.id)
  .then(note => {
    if (note) {
        response.json(note)
    } else {
        response.status(404).end()
    }
  })
  .catch(error => next(error))
})

const errorHandler = (error, request, response, next) => {
    console.error(error.message)

    if (error.name === 'CastError') {
        return response.status(400).send({ error: 'malformatted id'})
    }
    next(error)
}

app.delete('/api/notes/:id', (request, response) => {
    const id = request.params.id
    notes = notes.filter(note => note.id !== id)

    response.status(204).end()
})

app.delete('/api/notes/:id', (request, response, next) => {
    Note.findByIdAndDelete(request.params.id)
    .then(result => {
        response.status(204).end()
    })
    .catch(error => next(error))
})

app.put('/api/notes/:id', (request, response, next ) => {
    const {content, important } = request.body

    Note.findById(request.params.id)
    .then(note => {
        if (!note) {
            return response.status(404).end()
        }

        note.content = content
        note.important = important

        return note.save().then((updateNote) => {
            response.json(updateNote)
        })
    })
    .catch(error => next(error))
})

// Keep fallback middleware after the application routes.
app.use(unknownEndpoint)
app.use(errorHandler)

const generatedId = () => {
    const maxId = notes.length > 0
        ? Math.max(...notes.map(n => Number(n.id)))
        : 0
    return String(maxId + 1)
}


//start the server and listen on port 3001
//bind the http server assigned to the app variable.
const PORT = process.env.PORT
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`)
})


