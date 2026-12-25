// Every city in the page against the time zone database, for 1 January 2027.
import assert from 'node:assert/strict'
import test from 'node:test'
import { regions, hosts } from './lists.mjs'

// Older versions lack the 2026 changes in Canada (the last one came with 2026e).
const OLDEST_TZ = '2026e'

const ZONES = {
  'Tabwakea Village': 'Pacific/Kiritimati', 'Line Islands (Kiribati)': 'Pacific/Kiritimati',
  Auckland: 'Pacific/Auckland', 'Apia (Samoa)': 'Pacific/Apia', Tokelau: 'Pacific/Fakaofo', Tonga: 'Pacific/Tongatapu',
  'Suva (Fiji)': 'Pacific/Fiji', 'Marshall Islands': 'Pacific/Majuro', Nauru: 'Pacific/Nauru', Tuvalu: 'Pacific/Funafuti',
  'Petropavlovsk-Kamchatsky': 'Asia/Kamchatka',
  Melbourne: 'Australia/Melbourne', Sydney: 'Australia/Sydney', 'Nouméa': 'Pacific/Noumea', 'Solomon Islands': 'Pacific/Guadalcanal',
  Vanuatu: 'Pacific/Efate', 'Yuzhno-Sakhalinsk': 'Asia/Sakhalin',
  Brisbane: 'Australia/Brisbane', Guam: 'Pacific/Guam', 'Papua New Guinea': 'Pacific/Port_Moresby', Khabarovsk: 'Asia/Vladivostok',
  Tokyo: 'Asia/Tokyo', Seoul: 'Asia/Seoul', 'East Timor': 'Asia/Dili', Yakutsk: 'Asia/Yakutsk',
  Taipei: 'Asia/Taipei', Singapore: 'Asia/Singapore', 'Hong Kong': 'Asia/Hong_Kong', Manila: 'Asia/Manila',
  'Ulan Bator': 'Asia/Ulaanbaatar', Irkutsk: 'Asia/Irkutsk',
  Bangkok: 'Asia/Bangkok', Jakarta: 'Asia/Jakarta', Hanoi: 'Asia/Ho_Chi_Minh', 'Phnom Penh': 'Asia/Phnom_Penh', Novosibirsk: 'Asia/Novosibirsk',
  Dhaka: 'Asia/Dhaka', 'Thimphu (Bhutan)': 'Asia/Thimphu', 'Bishkek (Kyrgyzstan)': 'Asia/Bishkek', Omsk: 'Asia/Omsk',
  Karachi: 'Asia/Karachi', Tashkent: 'Asia/Tashkent', 'Malé (Maldives)': 'Indian/Maldives', Yekaterinburg: 'Asia/Yekaterinburg',
  Dubai: 'Asia/Dubai', Seychelles: 'Indian/Mahe', Tbilisi: 'Asia/Tbilisi', Samara: 'Europe/Samara',
  Moscow: 'Europe/Moscow', Istanbul: 'Europe/Istanbul', Baghdad: 'Asia/Baghdad', Djibouti: 'Africa/Djibouti',
  Helsinki: 'Europe/Helsinki', Cairo: 'Africa/Cairo', Athens: 'Europe/Athens', Jerusalem: 'Asia/Jerusalem', Harare: 'Africa/Harare',
  Barcelona: 'Europe/Madrid', Amsterdam: 'Europe/Amsterdam', Berlin: 'Europe/Berlin', Brussels: 'Europe/Brussels', Tunis: 'Africa/Tunis',
  London: 'Europe/London', Lisbon: 'Europe/Lisbon', Monrovia: 'Africa/Monrovia', 'Canary Islands': 'Atlantic/Canary',
  'Ponta Delgada (Azores)': 'Atlantic/Azores',
  Nuuk: 'America/Nuuk', Ittoqqortoormiit: 'America/Scoresbysund', 'Fernando de Noronha': 'America/Noronha', 'South Georgia': 'Atlantic/South_Georgia',
  'Buenos Aires': 'America/Argentina/Buenos_Aires', 'São Paulo': 'America/Sao_Paulo', Santiago: 'America/Santiago',
  Halifax: 'America/Halifax', Caracas: 'America/Caracas', 'Santo Domingo': 'America/Santo_Domingo', Pituffik: 'America/Thule',
  'New York': 'America/New_York', Toronto: 'America/Toronto', Winnipeg: 'America/Winnipeg', Lima: 'America/Lima',
  'Port-au-Prince': 'America/Port-au-Prince', 'Bogotá': 'America/Bogota',
  Edmonton: 'America/Edmonton', Calgary: 'America/Edmonton', Chicago: 'America/Chicago', 'Mexico City': 'America/Mexico_City', Managua: 'America/Managua',
  Denver: 'America/Denver', Vancouver: 'America/Vancouver', 'Ciudad Juárez': 'America/Ciudad_Juarez',
  'San Francisco': 'America/Los_Angeles', 'Los Angeles': 'America/Los_Angeles', Seattle: 'America/Los_Angeles', Tijuana: 'America/Tijuana',
  Anchorage: 'America/Anchorage', Rikitea: 'Pacific/Gambier',
  Honolulu: 'Pacific/Honolulu', 'Avarua (Cook Islands)': 'Pacific/Rarotonga',
  'Tāfuna': 'Pacific/Pago_Pago', 'Alofi (Niue)': 'Pacific/Niue',
  'Howland and Baker Islands (Uninhabited)': 'Etc/GMT+12'
}
const NOT_A_PLACE = ['End of Day AoE']

// "+05:30" for a zone at an instant.
function offsetAt (zone, instant) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
    .formatToParts(instant).find((p) => p.type === 'timeZoneName').value
  return name === 'GMT' ? '+00:00' : name.slice(3)
}

test(`cities have their region's offset at its midnight (time zone database ${process.versions.tz})`, (t) => {
  t.diagnostic(`time zone database: ${process.versions.tz} (Node ${process.versions.node}, ICU ${process.versions.icu})`)
  console.log(`time zone database: ${process.versions.tz}`)
  assert.ok(process.versions.tz >= OLDEST_TZ, `this Node has time zone database ${process.versions.tz}; use one with ${OLDEST_TZ} or newer`)
  const wrong = []
  for (const { offset, city } of regions()) {
    const found = /^UTC([+-])(\d+) (.+)$/.exec(city)
    assert.ok(found, `"${city}" does not start with its UTC offset`)
    assert.equal(`${found[1]}${found[2].padStart(2, '0')}:00`, offset, city)
    const midnight = new Date('2027-01-01T00:00:00' + offset)
    for (const place of found[3].split(', ').filter((p) => !NOT_A_PLACE.includes(p))) {
      if (!ZONES[place]) wrong.push(`${place}: no time zone given in this test (or misspelt)`)
      else if (offsetAt(ZONES[place], midnight) !== offset) wrong.push(`${place}: ${offsetAt(ZONES[place], midnight)}, listed at ${offset}`)
    }
  }
  assert.deepEqual(wrong, [])
})

test('regions run from the first midnight to the last, and every animation has a region', () => {
  const offsets = Array.from(regions(), (r) => r.offset)
  const hours = offsets.map((o) => Number(o.slice(0, 3)))
  assert.deepEqual(hours, Array.from({ length: 27 }, (_, i) => 14 - i))
  assert.deepEqual(Array.from(Object.keys(hosts())).filter((o) => !offsets.includes(o)), [])
})
