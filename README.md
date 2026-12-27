# Daif Academy salary app

Each assistant signs in and sees every part of their salary, confirms they received it, rates the month and reports a problem. The manager adds salaries, answers reports and makes logins.

This repository is public, so it holds the app's code only. **Never commit salaries, names, usernames, passwords or personal links.**

- The app: Vite, React and TypeScript, published to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`.
- The data: the private `salary` schema in the homework-tracker Supabase project. The browser can only call one function, `public.salary_api`, and it checks the sign-in every time. The scripts are in `supabase/`, run in order.
- `.env` holds the project address and its publishable key. Both are public by design.

## Work on it

```
npm ci
npm run dev
npm test
npm run build
```

## Monthly salaries

Everything is in "New period". What you prepare there is saved as you type, and assistants cannot see it.

1. Import the monthly sheet (.xlsx, .csv or PDF), or choose a department and write what each person gets. The app reads two layouts: a department title with names and amounts under it, or a table with the headings Name, Department and Amount (Period, Note, Chats and Chat Rate are optional). It asks about any name that could be more than one person, and it says when a total in the sheet does not match its rows.
2. Read "Check and create", then create the period. It becomes the current period and stays hidden.
3. Overview: compare the total and read "Worth checking", then press "Show it".

"Salaries" exports a period: Excel holds each name and final salary, and the PDF is a report with every line behind them, drawn in `src/report.ts` (it is not a print of the page). `src/fonts` holds Alexandria (SIL Open Font License) as fixed weights for that report.

"Payroll" holds the pay rules of each department and saves them as a PDF (`src/rulesPdf.ts`). Only the admin gets them, and every older version stays in `salary.rules_old`.

"My account" shows each person their username and personal link, and changes the username or password. A sign-in is kept for 60 days on that device unless "Keep me signed in" is unticked (then 6 hours), so the personal link opens the page straight away. When a new version is published, a page being opened loads it by itself and pages already open show "Refresh now" (`src/Update.tsx`).

A period that already has salaries is refused. The period after `NOV-DEC 2026` is written `DEC 2026-JAN 2027`, with both years.

## People

"Links and logins" is one table of everyone. "Show passwords" lists each assistant's password, read from `salary.passwords` only when it is pressed; the assistants are told this where they type one. The admin's own password is never stored that way. A password chosen before 27 December 2026 appears after that person's next sign-in. "Edit" changes a name, marks a person as Stopped (no sign-in, past salaries stay), makes a new password, or deletes. Deleting stops the sign-in and takes the name off the lists. Past salaries stay, and the person can be brought back.

## Manager login

It is made in the Supabase SQL editor. The result shows a temporary password once:

```sql
select * from salary.issue_account('ADMIN');
```
