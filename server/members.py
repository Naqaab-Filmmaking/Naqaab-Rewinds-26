"""Makes .private/members.csv from the Naqaab Database spreadsheet: Naqaab ID, position and emails of every active member.

    python server/members.py "path/to/Naqaab Database.xlsx"
    npm run admin members .private/members.csv

Emails that are not in the spreadsheet go in .private/more-emails.csv, one on each line: Naqaab ID, email.
Sending the list to Supabase replaces the whole table there, so an email added only in Supabase is lost.

Both files hold personal details. .private is never put in git."""
import csv, pathlib, re, sys, warnings
import openpyxl
warnings.simplefilter("ignore")
MAIL = re.compile(r"^[\w.+-]+@(?:gmail\.com|googlemail\.com|learner\.manipal\.edu)$", re.I)
book = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
def rows(name):
    head, *rest = book[name].iter_rows(values_only=True); return [{str(k): str(v).strip() if v is not None else "" for k, v in zip(head, r) if k} for r in rest if any(r)]
def position(t):
    """What someone on the board does; for everybody else, their committee."""
    if t["Committee"] != "Board": return t["Committee"]
    heads = " and ".join(re.sub(r"\s*\([A-Z]+\)", "", h.strip()) for h in t["Department Head Of"].split(";") if h.strip())
    return t["Executive Role"] or (f"Head of {heads}" if heads else "Board member")
years = rows("Tenure"); now = max(t["Academic Year"] for t in years if t["Academic Year"]); does = {t["Naqaab ID"]: position(t) for t in years if t["Academic Year"] == now and t["Naqaab ID"]}
people = [p for p in rows("People") if p["Naqaab ID"] and p["Status"] == "Active"]; out = pathlib.Path(__file__).resolve().parent.parent / ".private" / "members.csv"; out.parent.mkdir(exist_ok=True)
lines = [[p["Naqaab ID"], does.get(p["Naqaab ID"], p["Current Committee"]).replace(",", " and"), *dict.fromkeys(m.lower() for k in ("Personal Email", "Learner ID") if MAIL.match(m := p[k].replace(" ", "")))] for p in people]
more = out.with_name("more-emails.csv")
for i, m, *_ in csv.reader(open(more, encoding="utf8")) if more.exists() else []:
    for x in lines:
        if x[0] == i.strip() and MAIL.match(m.strip()) and m.strip().lower() not in x: x.append(m.strip().lower())
with open(out, "w", newline="", encoding="utf8") as f: csv.writer(f).writerows([["Naqaab ID", "Position", "Email", "Email"], *lines])
print(f"{len(lines)} members saved to .private/members.csv, {sum(len(x) == 2 for x in lines)} of them without an email that can be used.")
