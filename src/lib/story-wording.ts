type Clauses = { role: string; feature: string; benefit: string };

export function benefitClause(value: string) {
  return value.trim().replace(/^(?:so\s+that\b[\s,:;-]*)+/i, "").trim();
}

function singularRole(role: string) {
  let noun = role.trim().replace(/^(?:as\s+)?(?:an?|the)\s+/i, "");
  noun = noun.replace(/\b(students|members|users|reviewers|managers|administrators|agents|teachers|officers|employees|engineers|customers|operators|patients|doctors|nurses|learners|instructors|analysts|owners|guests)$/i, word => word.slice(0, -1));
  if (/\bstaff$/i.test(noun)) noun += " member";
  if (/^[A-Z][a-z]/.test(noun)) noun = noun[0].toLowerCase() + noun.slice(1);
  const an = /^(?:honest|hour|heir)/i.test(noun) || (/^[aeiou]/i.test(noun) && !/^(?:uni(?:t|v)|us(?:er|ual)|eu|one)/i.test(noun));
  return (an ? "an " : "a ") + noun;
}

function rolePhrase(role: string) {
  // A combined audience describes alternative personas for a single first-person story.
  const roles = role.trim().split(/\s*,\s*(?:(?:and|or)\s+)?|\s+(?:and|or|&)\s+/i).filter(Boolean);
  // Keep compound job titles such as "research and development engineer" together.
  if (roles.length > 1 && roles.some(part => !/\b(?:students?|staff|members?|users?|reviewers?|managers?|administrators?|agents?|teachers?|officers?|employees?|engineers?|customers?|operators?|patients?|doctors?|nurses?|learners?|instructors?|analysts?|owners?|guests?)$/i.test(part))) {
    return singularRole(role);
  }
  return roles.map(singularRole).join(" or ");
}

export function composeStory({ role, feature, benefit }: Clauses, language:"ar"|"en"="en") {
  if(language==="ar") {
    const sentence=`بصفتي ${role}، أريد ${feature} حتى ${benefit}`.trimEnd();
    return /[.!?؟]$/u.test(sentence)?sentence:sentence+".";
  }
  const action = feature.trim().replace(/^I want\s+/i, "");
  const want = /^(?:to|a|an|the|my|our|more|less|access to)\b/i.test(action) ? action : "to " + action;
  const sentence = `As ${rolePhrase(role)}, I want ${want} so that ${benefitClause(benefit)}`.trimEnd();
  return /[.!?؟]$/u.test(sentence) ? sentence : sentence + ".";
}

export function hasStoryOverride(item: Clauses & {story: string}) {
  const old = `As a ${item.role}, I want ${item.feature} so that ${benefitClause(item.benefit)}`.trimEnd();
  const previous = /[.!?؟]$/u.test(old) ? old : old + ".";
  const legacy = `As a ${item.role}, I want ${item.feature} so that ${item.benefit}.`;
  return item.story !== composeStory(item) && item.story !== composeStory(item,"ar") && item.story !== previous && item.story !== legacy;
}

export function proposedStoryCorrection(item: Clauses & { story: string }) {
  const original = `As a ${item.role}, I want ${item.feature} so that ${item.benefit}.`;
  if (item.story !== original || benefitClause(item.benefit) === item.benefit.trim() || benefitClause(item.benefit).length < 3) return null;
  return composeStory(item);
}
