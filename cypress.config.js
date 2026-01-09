// cypress.config.js
const { defineConfig } = require('cypress')
const fs = require('fs')
const path = require('path')

module.exports = defineConfig({
  e2e: {
    setupNodeEvents(on, config) {
      on('task', {
        readTestUrl() {
          return JSON.parse(fs.readFileSync('cypress/config/test-url.json', 'utf8'))
        },
        writeOutput({ report, allOk, url }) {
          const data = { report, allOk, url, timestamp: new Date().toISOString() }
          fs.writeFileSync('cypress/results/form-result.json', JSON.stringify(data, null, 2))
          return null
        }
      })
    },
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: false,
    video: false,
    screenshotOnRunFailure: false,
    defaultCommandTimeout: 20000,
    pageLoadTimeout: 60000
  }
})