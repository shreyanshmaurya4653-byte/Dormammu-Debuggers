const fs = require('fs');
const path = require('path');

const PREFERRED_INDIAN_IATA = [
  'DEL',
  'BOM',
  'BLR',
  'HYD',
  'MAA',
  'CCU',
  'AMD',
  'PNQ',
  'COK',
  'GAU',
];

/**
 * Parse a single RFC 4180 CSV line into an array of field strings.
 */
function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  fields.push(current.trim());
  return fields;
}

/**
 * Load and parse 8-10 major Indian airports from data/airports.csv.
 * Returns objects containing Airport model fields plus lat/lon for distance calculation.
 */
function parseIndianAirports(
  csvPath = path.resolve(__dirname, '../../data/airports.csv'),
  limit = 10
) {
  const raw = fs.readFileSync(csvPath, 'utf8');
  const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) {
    throw new Error(`No airport records found in ${csvPath}`);
  }

  const headers = parseCsvLine(lines[0]);
  const idx = {
    type: headers.indexOf('type'),
    name: headers.indexOf('name'),
    lat: headers.indexOf('latitude_deg'),
    lon: headers.indexOf('longitude_deg'),
    country: headers.indexOf('iso_country'),
    city: headers.indexOf('municipality'),
    scheduled: headers.indexOf('scheduled_service'),
    iata: headers.indexOf('iata_code'),
  };

  for (const [key, colIndex] of Object.entries(idx)) {
    if (colIndex === -1) {
      throw new Error(`Missing required CSV column for "${key}" in ${csvPath}`);
    }
  }

  const candidatesByCode = new Map();

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const country = cols[idx.country];
    const type = cols[idx.type];
    const scheduled = cols[idx.scheduled];
    const iata = (cols[idx.iata] || '').toUpperCase();
    const city = cols[idx.city];
    const name = cols[idx.name];

    if (
      country !== 'IN' ||
      type !== 'large_airport' ||
      scheduled !== 'yes' ||
      !/^[A-Z]{3}$/.test(iata) ||
      !city ||
      !name
    ) {
      continue;
    }

    if (!candidatesByCode.has(iata)) {
      candidatesByCode.set(iata, {
        code: iata,
        name,
        city,
        country: 'India',
        timezone: 'Asia/Kolkata',
        latitude: Number.parseFloat(cols[idx.lat]),
        longitude: Number.parseFloat(cols[idx.lon]),
      });
    }
  }

  const selected = [];
  for (const code of PREFERRED_INDIAN_IATA) {
    if (candidatesByCode.has(code) && selected.length < limit) {
      selected.push(candidatesByCode.get(code));
      candidatesByCode.delete(code);
    }
  }

  for (const airport of candidatesByCode.values()) {
    if (selected.length >= limit) break;
    selected.push(airport);
  }

  if (selected.length < 8) {
    throw new Error(
      `Expected at least 8 valid Indian airports in ${csvPath}, found ${selected.length}`
    );
  }

  return selected;
}

module.exports = {
  parseCsvLine,
  parseIndianAirports,
};
