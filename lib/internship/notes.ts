export interface CompanyBio {
  about: string
  skills: string[]
}

const BIO = /\*\*About [^\n]*\*\*\n[\s\S]*?\*\*Skills they hire for\*\*\n(?:- [^\n]*(?:\n|$))*/

/** Puts the company summary in a card's notes, replacing an earlier one and
 *  leaving everything he wrote himself. */
export function mergeBio(notes: string | null, company: string, bio: CompanyBio): string {
  const block = `**About ${company}**\n${bio.about.trim()}\n\n**Skills they hire for**\n${bio.skills.map(s => `- ${s.trim()}`).join('\n')}`
  const own = notes?.trim() ?? ''
  if (BIO.test(own)) return own.replace(BIO, () => `${block}\n`).trim()
  return own ? `${own}\n\n${block}` : block
}
