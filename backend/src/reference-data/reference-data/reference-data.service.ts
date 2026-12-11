import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { Model } from 'mongoose';
import { Airport, ReferenceValue } from './reference.schema';

type CsvRow = Record<string, string>;
export type CountryRecord = { code: string; name: string; currency: string };
export type CityRecord = { code: string; name: string; country: string };
export type AttractionRecord = { code: string; name: string; cityId: string };
export type CurrencyValue = { code: string; name: string; symbol: string };

/**
 * Loads the official reference datasets (countries, cities, airports,
 * attractions and currencies) from backend/seed-data at startup, upserts them
 * into MongoDB preserving the dataset IDs, and exposes lookups used by the
 * flights, hotels and itineraries modules.
 */
@Injectable()
export class ReferenceDataService implements OnModuleInit {
  private readonly airportsByCode = new Map<string, Omit<Airport, '_id'>>();
  private readonly countriesByCode = new Map<string, CountryRecord>();
  private readonly citiesById = new Map<string, CityRecord>();
  private readonly attractionsById = new Map<string, AttractionRecord>();
  private readonly currenciesByCode = new Map<string, CurrencyValue>();

  constructor(
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
    @Optional() @InjectModel(ReferenceValue.name) private readonly referenceValues?: Model<ReferenceValue>,
  ) {}

  async onModuleInit() {
    const directory = this.datasetDirectory();

    const countryRows = this.readDataset(directory, 'countries.csv');
    for (const row of countryRows) {
      const code = this.first(row, 'code', 'country_code').toUpperCase();
      const name = this.first(row, 'name');
      if (!code || !name) throw new Error('Each countries.csv row needs code and name');
      this.countriesByCode.set(code, { code, name, currency: this.first(row, 'currency', 'currency_code').toUpperCase() });
    }

    const cityRows = this.readDataset(directory, 'cities.csv');
    for (const row of cityRows) {
      const code = this.first(row, 'city_id', 'code', 'city');
      const name = this.first(row, 'name');
      const country = this.first(row, 'country_code', 'country').toUpperCase();
      if (!code || !name) throw new Error('Each cities.csv row needs city_id and name');
      this.citiesById.set(code.toLowerCase(), { code, name, country });
    }

    const attractionRows = this.readDataset(directory, 'attractions.csv');
    for (const row of attractionRows) {
      const code = this.first(row, 'attraction_id', 'code', 'id');
      const name = this.first(row, 'name');
      const cityId = this.first(row, 'city_id', 'city');
      if (!code || !name) throw new Error('Each attractions.csv row needs attraction_id and name');
      this.attractionsById.set(code.toLowerCase(), { code, name, cityId });
    }

    const airportRows = this.readDataset(directory, 'airports.csv');
    const airportSeed = airportRows.map((row) => {
      const code = this.first(row, 'iata_code', 'code').toUpperCase();
      const cityId = this.first(row, 'city_id');
      const countryCode = this.first(row, 'country_code', 'country').toUpperCase();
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
      // Airports referenced in the official airport file are themselves a
      // valid city/country source when the smaller city dataset lacks them.
      if (!this.citiesById.has(cityId.toLowerCase())) {
        this.citiesById.set(cityId.toLowerCase(), { code: cityId, name: cityId, country: countryCode });
      }
      if (!this.countriesByCode.has(countryCode)) {
        this.countriesByCode.set(countryCode, { code: countryCode, name: countryCode, currency: '' });
      }
      return airport;
    });

    // Upserts preserve original IDs and let shared Atlas data keep other collections untouched.
    await this.airports.bulkWrite(airportSeed.map((airport) => ({
      updateOne: { filter: { code: airport.code }, update: { $set: airport }, upsert: true },
    })), { ordered: false });

    const currencyRows = this.readDataset(directory, 'currencies.csv');
    for (const row of currencyRows) {
      const code = this.first(row, 'code', 'currency_code').toUpperCase();
      const name = this.first(row, 'name');
      if (!code || !name) throw new Error('Each currencies.csv row needs code and name');
      this.currenciesByCode.set(code, { code, name, symbol: this.first(row, 'symbol') });
    }
    // Every currency listed in countries.csv must be a supported currency.
    for (const country of this.countriesByCode.values()) {
      if (country.currency && !this.currenciesByCode.has(country.currency)) {
        this.currenciesByCode.set(country.currency, { code: country.currency, name: country.currency, symbol: country.currency });
      }
    }

    if (this.referenceValues) {
      const rows: Array<{ category: string; code: string; name: string; country?: string; cityId?: string; currency?: string }> = [];
      for (const country of this.countriesByCode.values()) {
        rows.push({ category: 'country', code: country.code, name: country.name, country: country.code, currency: country.currency });
      }
      for (const city of this.citiesById.values()) {
        rows.push({ category: 'city', code: city.code, name: city.name, country: city.country, cityId: city.code });
      }
      for (const attraction of this.attractionsById.values()) {
        rows.push({ category: 'attraction', code: attraction.code, name: attraction.name, cityId: attraction.cityId });
      }
      for (const currency of this.currenciesByCode.values()) {
        rows.push({ category: 'currency', code: currency.code, name: currency.name });
      }
      if (rows.length) {
        await this.referenceValues.bulkWrite(rows.map((row) => ({
          updateOne: {
            filter: { category: row.category, code: row.code },
            update: { $set: row },
            upsert: true,
          },
        })), { ordered: false });
      }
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

  /** Country codes from countries.csv (fallback: airports). */
  listCountries() {
    return [...this.countriesByCode.keys()].sort();
  }

  /** City ids exactly as supplied by cities.csv / airports.csv. */
  listCities() {
    return [...this.citiesById.values()].map((city) => city.code).sort();
  }

  listValues(category: string) {
    switch (category.trim().toLowerCase()) {
      case 'currency':
        return [...this.currenciesByCode.values()];
      case 'country':
        return [...this.countriesByCode.values()];
      case 'city':
        return [...this.citiesById.values()];
      case 'attraction':
        return [...this.attractionsById.values()];
      default:
        return [];
    }
  }

  findCountry(code: string) { return this.countriesByCode.get(code.trim().toUpperCase()) ?? null; }
  findCity(cityId: string) { return this.citiesById.get(cityId.trim().toLowerCase()) ?? null; }
  findAttraction(id: string) { return this.attractionsById.get(id.trim().toLowerCase()) ?? null; }

  listAirportCityIds() { return [...new Set([...this.airportsByCode.values()].map((airport) => airport.cityId))].sort(); }
  listAirportCountryCodes() { return [...new Set([...this.airportsByCode.values()].map((airport) => airport.countryCode.toUpperCase()))].sort(); }
  hasAirportCityId(cityId: string) {
    const needle = cityId?.trim().toLowerCase();
    if (!needle) return false;
    return this.citiesById.has(needle) || this.listAirportCityIds().some((id) => id.toLowerCase() === needle);
  }
  hasAirportCountryCode(countryCode: string) {
    const needle = countryCode?.trim().toUpperCase();
    return Boolean(needle) && (this.countriesByCode.has(needle) || this.listAirportCountryCodes().includes(needle));
  }

  /** Airport codes located in any of the supplied country codes. */
  airportsForCountries(countryCodes: string[]) {
    const wanted = new Set(countryCodes.map((code) => code.trim().toUpperCase()));
    return [...this.airportsByCode.values()]
      .filter((airport) => wanted.has(airport.countryCode.toUpperCase()))
      .map((airport) => airport.code);
  }

  /** Airport codes located in any of the supplied city ids (case-insensitive). */
  airportsForCities(cityIds: string[]) {
    const wanted = new Set(cityIds.map((id) => id.trim().toLowerCase()));
    return [...this.airportsByCode.values()]
      .filter((airport) => wanted.has(airport.cityId.toLowerCase()))
      .map((airport) => airport.code);
  }

  /** Country/city labels used to make itinerary results readable. */
  destinationLabels(codes: string[]) {
    const wanted = new Set(codes.map((code) => code.trim().toLowerCase()));
    return [...this.airportsByCode.values()]
      .filter((airport) => wanted.has(airport.code.toLowerCase()) || wanted.has(airport.cityId.toLowerCase()) || wanted.has(airport.countryCode.toLowerCase()))
      .map((airport) => ({
        code: airport.code,
        name: airport.name,
        city: airport.cityId,
        country: airport.countryCode,
      }));
  }

  /** Absolute seed-data directory, resilient to running from repo root or backend/. */
  private datasetDirectory() {
    const candidates = [
      join(process.cwd(), 'seed-data'),
      join(process.cwd(), 'backend', 'seed-data'),
      join(__dirname, '..', '..', '..', 'seed-data'),
    ];
    return candidates.find((candidate) => existsSync(join(candidate, 'airports.csv'))) ?? candidates[0];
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
