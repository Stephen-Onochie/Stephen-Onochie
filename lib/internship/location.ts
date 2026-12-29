import type { Application } from '@/types/internship'

const STATE_CODES = new Set(
  'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA PR RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ')
)
const STATE_NAMES =
  /\b(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|district of columbia|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|puerto rico|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming)\b/i
const US_NAME = /\b[Uu]nited [Ss]tates\b|\bUNITED STATES\b|\bU\.S\.|\bUSA?\b/

const PROVINCE_CODES = new Set('ON BC AB QC MB SK NS NB NL PE YT NU'.split(' '))
const FOREIGN_NAME =
  /\b(canada|ontario|british columbia|alberta|qu[eé]bec|manitoba|saskatchewan|nova scotia|new brunswick|newfoundland|united kingdom|england|scotland|wales|ireland|france|germany|netherlands|belgium|luxembourg|switzerland|austria|spain|portugal|italy|greece|denmark|sweden|norway|finland|iceland|poland|czechia|czech republic|slovakia|hungary|romania|bulgaria|serbia|croatia|slovenia|estonia|latvia|lithuania|ukraine|turkey|türkiye|israel|egypt|nigeria|kenya|ghana|south africa|morocco|saudi arabia|united arab emirates|qatar|india|pakistan|bangladesh|sri lanka|china|hong kong|taiwan|japan|south korea|korea|singapore|malaysia|indonesia|philippines|thailand|vietnam|australia|new zealand|(?<!new )mexico|brazil|argentina|chile|colombia|costa rica|peru)\b/i
const FOREIGN_CODE = /\b(CAN|UK|GB|UAE)\b/

const CANADIAN_CITY =
  /^(toronto|montr[eé]al|vancouver|ottawa|calgary|edmonton|mississauga|waterloo|kitchener|markham|winnipeg|halifax|hamilton|burnaby|brampton|scarborough|qu[eé]bec city|vaughan|kanata|laval|saskatoon|regina)$/i
const INDIAN_CITY = /^(bangalore|bengaluru|hyderabad|mumbai|pune|chennai|delhi|new delhi|noida|gurgaon|gurugram|kolkata|ahmedabad)$/i
const GERMAN_CITY = /^(berlin|munich|münchen|hamburg|frankfurt|stuttgart|cologne|köln|dresden|düsseldorf)$/i
// Only cities whose bare name nearly always means the one abroad.
const FOREIGN_CITY =
  /^(toronto|montr[eé]al|vancouver|ottawa|calgary|edmonton|mississauga|markham|winnipeg|london|paris|dublin|berlin|munich|amsterdam|zurich|zürich|tokyo|shanghai|beijing|shenzhen|taipei|seoul|sydney|melbourne|tel aviv|bangalore|bengaluru|hyderabad|mumbai|pune|chennai|gurgaon|gurugram|noida)$/i

/** A two-letter code at either end of a part: "TX", "TX 78701", "Austin TX", "CA-Menlo Park". */
function regionCode(part: string): string | null {
  return part.match(/(?:^|[\s-])([A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?$/)?.[1] ?? part.match(/^([A-Z]{2})\s*-/)?.[1] ?? null
}

/** CA, IN and DE are also country codes: "Toronto, CA" is Canada, "Dublin, CA" is California. */
function isCountryNotState(code: string, before: string[]): boolean {
  const near = before.slice(-2)
  if (code === 'CA') return near.some(p => CANADIAN_CITY.test(p) || PROVINCE_CODES.has(regionCode(p) ?? ''))
  if (code === 'IN') return near.some(p => INDIAN_CITY.test(p))
  if (code === 'DE') return near.some(p => GERMAN_CITY.test(p))
  return false
}

/** True only when a location names somewhere abroad and nowhere in the US.
 *  Blank or vague locations are false, so a posting is never lost to a guess. */
export function isOutsideUS(location: string | null | undefined): boolean {
  const parts = (location ?? '')
    .replace(/\(.*?\)/g, m => `, ${m.slice(1, -1)}`)
    .split(/[,;|/\n•]+|\s+(?:or|and)\s+/)
    .map(p => p.trim())
    .filter(Boolean)
  let foreign = false
  for (const [i, part] of parts.entries()) {
    if (US_NAME.test(part) || STATE_NAMES.test(part)) return false
    const code = regionCode(part)
    if (code && STATE_CODES.has(code)) {
      if (!isCountryNotState(code, parts.slice(0, i))) return false
      foreign = true
    } else if ((code && PROVINCE_CODES.has(code)) || FOREIGN_NAME.test(part) || FOREIGN_CODE.test(part) || FOREIGN_CITY.test(part)) {
      foreign = true
    }
  }
  return foreign
}

/** Scanned cards he hasn't acted on, located abroad. Ones he added or applied to always show. */
export function isHiddenNonUS(app: Pick<Application, 'stage' | 'created_via' | 'location'>, usOnly: boolean): boolean {
  return usOnly && app.stage === 'wishlist' && app.created_via === 'ingestion' && isOutsideUS(app.location)
}
