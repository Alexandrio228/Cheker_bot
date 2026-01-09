// bot.js
const { Telegraf } = require('telegraf')
const { exec } = require('child_process')
const fs = require('fs')
const path = require('path')
const { google } = require('googleapis')

const BOT_TOKEN = '8416750673:AAGWz-u1eGxfitJJALzt8kghKjyQMaycDXM'
const CHAT_ID = '7777784485'

const SPREADSHEET_ID = '1B5z0XT2xus5n_yui6mp4_gro_LtznCu0WP7aHYk5-5o'
const SHEET_NAME = 'Проверка на корректность '

const bot = new Telegraf(BOT_TOKEN)

const RESULT_PATH = path.join(__dirname, 'cypress', 'results', 'form-result.json')
const CONFIG_PATH = path.join(__dirname, 'cypress', 'config', 'test-url.json')

;[path.dirname(RESULT_PATH), path.dirname(CONFIG_PATH)].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
})

let sheetData = {}

async function loadSheetConfig() {
  const auth = new google.auth.GoogleAuth({
    keyFile: path.join(__dirname, 'google-credentials.json'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly']
  })

  const sheets = google.sheets({ version: 'v4', auth })
  const resp = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${SHEET_NAME}!A:J`
  })

  const rows = resp.data.values
  const configs = {}
  const regions = ['РОСТОВ', 'КРАСНОДАР', 'КРЫМ']

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    if (!row || row.length < 10 || !row[1]) continue
    if (row[0] && regions.some(r => String(row[0]).includes(r))) continue

    const domain = String(row[1]).toLowerCase().replace(/^www\./, '')
    const mango1 = String(row[4] || '').match(/site\/(\d+)/)?.[1] || ''
    const mango2 = String(row[6] || '').match(/site\/(\d+)/)?.[1] || ''

    configs[domain] = {
      site_id: String(row[2] || ''),
      showroom_id: String(row[3] || ''),
      mangoId: mango1 || mango2,
      metrica: String(row[8] || ''),
      goal: String(row[9] || '')
    }
  }

  return configs
}

bot.start(async (ctx) => {
  await ctx.reply('🔄 Загружаю таблицу...')
  try {
    sheetData = await loadSheetConfig()
    await ctx.reply(`✅ Готов! Отправляй ссылку.\nПоддерживается ${Object.keys(sheetData).length} сайтов.`)
  } catch (e) {
    console.error(e)
    await ctx.reply(`❌ Ошибка загрузки таблицы:\n${e.message}`)
  }
})

bot.on('text', async (ctx) => {
  let url = ctx.message.text.trim()
  if (!url.startsWith('http')) url = 'https://' + url

  let domain
  try {
    domain = new URL(url).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ctx.reply('❌ Неверный URL')
  }

  const config = sheetData[domain]
  if (!config) {
    return ctx.reply(`🔴 Сайт "${domain}" не найден в таблице.`)
  }

  if (fs.existsSync(RESULT_PATH)) fs.unlinkSync(RESULT_PATH)
  fs.writeFileSync(CONFIG_PATH, JSON.stringify({ url, config }, null, 2))

  await ctx.reply(`🚀 Проверяю: ${domain}`)

  exec('npx cypress run --headless --browser electron --spec cypress/e2e/check-form.cy.js', (err, stdout, stderr) => {
    setTimeout(() => {
      if (fs.existsSync(RESULT_PATH)) {
        try {
          const res = JSON.parse(fs.readFileSync(RESULT_PATH, 'utf8'))
          bot.telegram.sendMessage(ctx.chat.id, res.report, { parse_mode: 'HTML' })
        } catch (e) {
          bot.telegram.sendMessage(ctx.chat.id, `🟡 Ошибка: ${e.message}`)
        }
      } else {
        bot.telegram.sendMessage(ctx.chat.id, `🔴 Результат не получен.\nСайт: ${domain}`)
      }
    }, 3000)
  })
})

bot.launch()
console.log('🤖 Бот запущен')