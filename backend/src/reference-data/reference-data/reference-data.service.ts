import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { Model } from 'mongoose';
import { Airport, ReferenceValue } from './reference.schema';

type CsvRow = Record<string, string>;
type CurrencyValue = { code: string; name: string; symbol: string };
@Injectable()
export class ReferenceDataService implements OnModuleInit {
  private readonly airportsByCode = new Map<string, Omit<Airport, '_id'>>();
  private currencies: CurrencyValue[] = [];

  constructor(
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
    @Optional() @InjectModel(ReferenceValue.name) private readonly referenceValues?: Model<ReferenceValue>,
  ) {}

  async onModuleInit() {
    const directory = join(process.cwd(), 'seed-data');
    const airportRows = this.readDataset(directory, 'airports.csv');
    const airportSeed = airportRows.map((row) => {
      const code = this.first(row, 'iata_code', 'code');
      const cityId = this.first(row, 'city_id');
      const countryCode = this.first(row, 'country_code');
      const name = this.first(row, 'name');
      const timeZone = this.first(row, 'time_zone', 'timezone');
      if (!code || !cityId || !countryCode || !name || !timeZone) {
        throw new Error('Each airports.csv row needs iata_code, name, city_id, country_code, and time_zone');
      }
      const latitude = Number(this.first(row, 'latitude', 'lat'));
      const longitude = Number(this.first(row, 'longitude', 'lon', 'lng'));
      const coordinates = Number.isFinite(latitude) && Number.isFinite(longitude) && this.first(row, 'latitude', 'lat')
        ? { latitude, longitude }
        : {};
      const airport = { code, name, city: cityId, country: countryCode, cityId, countryCode, timeZone, ...coordinates };
      this.airportsByCode.set(code, airport);
      return airport;
    });

    // Upserts preserve original IDs and let shared Atlas data keep other collections untouched.
    await this.airports.bulkWrite(airportSeed.map((airport) => ({
      updateOne: { filter: { code: airport.code }, update: { $set: airport }, upsert: true },
    })), { ordered: false });

    const currencyRows = this.readDataset(directory, 'currencies.csv');
    this.currencies = currencyRows.map((row) => {
      const code = this.first(row, 'code', 'currency_code').toUpperCase();
      const name = this.first(row, 'name');
      if (!code || !name) throw new Error('Each currencies.csv row needs code and name');
      return { code, name, symbol: this.first(row, 'symbol') };
    });
    if (this.referenceValues && this.currencies.length) {
      await this.referenceValues.bulkWrite(this.currencies.map((currency) => ({
        updateOne: {
          filter: { category: 'currency', code: currency.code },
          update: { $set: { category: 'currency', code: currency.code, name: currency.name } },
          upsert: true,
        },
      })), { ordered: false });
    }
  }

  listAirports(search = '') {
    const rows = [...this.airportsByCode.values()];
    const needle = search.trim().toLowerCase();
    return needle ? rows.filter((airport) => [airport.code, airport.name, airport.cityId, airport.countryCode]
      .some((value) => value.toLowerCase().includes(needle))) : rows;
  }

  findAirport(code: string) {
    return this.airportsByCode.get(code.trim().toUpperCase()) ?? null;
  }

  listValues(category: string) {
    if (category === 'currency') return this.currencies;
    return [];
  }

  listAirportCityIds() { return [...new Set([...this.airportsByCode.values()].map((airport) => airport.cityId))].sort(); }
  listAirportCountryCodes() { return [...new Set([...this.airportsByCode.values()].map((airport) => airport.countryCode))].sort(); }
  hasAirportCityId(cityId: string) { return this.listAirportCityIds().includes(cityId); }
  hasAirportCountryCode(countryCode: string) { return this.listAirportCountryCodes().includes(countryCode); }

  /** Airport codes located in any of the supplied country codes. */
  airportsForCountries(countryCodes: string[]) {
    const wanted = new Set(countryCodes.map((code) => code.trim().toUpperCase()));
    return [...this.airportsByCode.values()]
      .filter((airport) => wanted.has(airport.countryCode))
      .map((airport) => airport.code);
  }

  /** Airport codes located in any of the supplied city ids. */
  airportsForCities(cityIds: string[]) {
    const wanted = new Set(cityIds.map((id) => id.trim().toUpperCase()));
    return [...this.airportsByCode.values()]
      .filter((airport) => wanted.has(airport.cityId))
      .map((airport) => airport.code);
  }

  /** Country/city labels used to make itinerary results readable. */
  destinationLabels(codes: string[]) {
    const wanted = new Set(codes.map((code) => code.trim().toUpperCase()));
    return [...this.airportsByCode.values()]
      .filter((airport) => wanted.has(airport.code) || wanted.has(airport.cityId) || wanted.has(airport.countryCode))
      .map((airport) => ({
        code: airport.code,
        name: airport.name,
        city: airport.cityId,
        country: airport.countryCode,
      }));
  }

  private readDataset(directory: string, fileName: string): CsvRow[] {
    const path = join(directory, fileName);
    if (!existsSync(path)) throw new Error(`Required reference dataset is missing: ${path}`);
    return this.parseCsv(readFileSync(path, 'utf8'));
  }

  private parseCsv(contents: string): CsvRow[] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    const text = contents.replace(/^\uFEFF/, '');
    for (let index = 0; index < text.length; index += 1) {
      const character = text[index];
      if (character === '"' && quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
      else if (character === '"') quoted = !quoted;
      else if (character === ',' && !quoted) { row.push(cell); cell = ''; }
      else if ((character === '\n' || character === '\r') && !quoted) {
        if (character === '\r' && text[index + 1] === '\n') index += 1;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += character;
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    const headers = rows.shift()?.map((header) => header.trim().toLowerCase()) ?? [];
    return rows.filter((values) => values.some((value) => value.trim())).map((values) =>
      Object.fromEntries(headers.map((header, index) => [header, (values[index] ?? '').trim()])),
    );
  }

  private first(row: CsvRow, ...keys: string[]) {
    for (const key of keys) if (row[key]?.trim()) return row[key].trim();
    return '';
  }
}
