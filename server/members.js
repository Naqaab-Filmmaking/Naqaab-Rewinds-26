// Reads .private/members.csv, which server/members.py makes from the Naqaab Database. One person on each line:
// Naqaab ID, position, then all of their emails.
export function readMembers(csv) {
  return csv.split(/\r?\n/).flatMap((row) => {
    const emails = row.toLowerCase().match(/[\w.+-]+@(?:gmail\.com|googlemail\.com|learner\.manipal\.edu)\b/g) ?? [], [id = "", position = ""] = row.split(",").map((c) => c.trim());
    return emails.map((email) => ({ email, member: /^NQ\d+$/i.test(id) ? id.toUpperCase() : emails[0], position: /@/.test(position) ? "" : position.slice(0, 80) }));
  });
}
