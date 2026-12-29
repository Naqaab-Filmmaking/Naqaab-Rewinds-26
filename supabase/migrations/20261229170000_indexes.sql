-- Look-ups that had no index: a member's position (asked for at every visit and beside every review), the picks of one film, and the picks of one award.
create index if not exists member_emails_member on member_emails (member);
create index if not exists picks_film on picks (film);
create index if not exists picks_award on picks (award);
