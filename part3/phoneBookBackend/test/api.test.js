const assert = require('node:assert/strict')
const http = require('node:http')
const { after, before, test } = require('node:test')
const { app, Person } = require('../index')

let server
let port

before(async () => {
  server = app.listen(0)
  await new Promise(resolve => server.once('listening', resolve))
  port = server.address().port
})

after(async () => {
  await new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  })
})

const request = (method, path, body) => new Promise((resolve, reject) => {
  const request = http.request({
    host: '127.0.0.1',
    port,
    method,
    path,
    headers: body ? { 'Content-Type': 'application/json' } : {},
  }, response => {
    let responseBody = ''
    response.setEncoding('utf8')
    response.on('data', chunk => { responseBody += chunk })
    response.on('end', () => resolve({
      status: response.statusCode,
      body: responseBody,
      headers: response.headers,
    }))
  })

  request.on('error', reject)
  if (body) {
    request.write(JSON.stringify(body))
  }
  request.end()
})

test('GET returns phonebook entries in the frontend API shape', async () => {
  const original = Person.find
  const persons = [{ id: 'person-id', name: 'Ada Lovelace', number: '555-0100' }]
  Person.find = async () => persons

  try {
    const response = await request('GET', '/api/persons')
    assert.equal(response.status, 200)
    assert.deepEqual(JSON.parse(response.body), persons)
  } finally {
    Person.find = original
  }
})

test('DELETE removes the selected database entry', async () => {
  const original = Person.findByIdAndDelete
  let deletedId
  Person.findByIdAndDelete = async id => {
    deletedId = id
  }

  try {
    const response = await request('DELETE', '/api/persons/person-id')
    assert.equal(response.status, 204)
    assert.equal(deletedId, 'person-id')
  } finally {
    Person.findByIdAndDelete = original
  }
})

test('PUT updates an entry and returns the saved person', async () => {
  const original = Person.findByIdAndUpdate
  const updatedPerson = { id: 'person-id', name: 'Ada Lovelace', number: '555-0100' }
  let updateArguments
  Person.findByIdAndUpdate = async (...args) => {
    updateArguments = args
    return updatedPerson
  }

  try {
    const response = await request('PUT', '/api/persons/person-id', {
      name: updatedPerson.name,
      number: updatedPerson.number,
    })
    assert.equal(response.status, 200)
    assert.deepEqual(JSON.parse(response.body), updatedPerson)
    assert.deepEqual(updateArguments, [
      'person-id',
      { name: updatedPerson.name, number: updatedPerson.number },
      { new: true, runValidators: true },
    ])
  } finally {
    Person.findByIdAndUpdate = original
  }
})

test('POST rejects names shorter than three characters', async () => {
  const originalFindOne = Person.findOne
  Person.findOne = async () => null

  try {
    const response = await request('POST', '/api/persons', {
      name: 'Al',
      number: '09-123456',
    })

    assert.equal(response.status, 400)
    assert.match(JSON.parse(response.body).error, /minimum allowed length/i)
  } finally {
    Person.findOne = originalFindOne
  }
})

test('POST rejects phone numbers that do not match the required format', async () => {
  const originalFindOne = Person.findOne
  Person.findOne = async () => null

  try {
    const response = await request('POST', '/api/persons', {
      name: 'Ada Lovelace',
      number: '12345678',
    })

    assert.equal(response.status, 400)
    assert.match(JSON.parse(response.body).error, /phone number must consist/i)
  } finally {
    Person.findOne = originalFindOne
  }
})

test('phone number validation rejects invalid formats', async () => {
  for (const number of ['12345678', '1-22334455', '10-22-334455']) {
    const person = new Person({ name: 'Ada Lovelace', number })
    await assert.rejects(person.validate(), error => {
      assert.match(error.errors.number.message, /phone number must consist/i)
      return true
    })
  }
})

test('phone number validation requires at least eight characters', async () => {
  const person = new Person({ name: 'Ada Lovelace', number: '12-1234' })
  await assert.rejects(person.validate(), error => {
    assert.match(error.errors.number.message, /minimum allowed length \(8\)/i)
    return true
  })
})

test('phone number validation accepts correctly formatted numbers', async () => {
  for (const number of ['09-1234556', '040-22334455']) {
    const person = new Person({ name: 'Ada Lovelace', number })
    await person.validate()
  }
})

test('database cast errors are handled by the error middleware', async () => {
  const original = Person.findById
  Person.findById = async () => {
    const error = new Error('invalid id')
    error.name = 'CastError'
    throw error
  }

  try {
    const response = await request('GET', '/api/persons/not-an-id')
    assert.equal(response.status, 400)
    assert.deepEqual(JSON.parse(response.body), { error: 'malformatted id' })
  } finally {
    Person.findById = original
  }
})

test('the built phonebook frontend and its assets are served', async () => {
  const page = await request('GET', '/')
  assert.equal(page.status, 200)
  const assetPath = page.body.match(/src="([^"]+\.js)"/)[1]
  const asset = await request('GET', assetPath)
  assert.equal(asset.status, 200)
  assert.match(asset.headers['content-type'], /javascript/)
})