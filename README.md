# Daif Academy salary app

Each assistant signs in and sees every part of their salary, confirms they received it, rates the month and reports a problem. The manager adds salaries, answers reports and makes logins.

This repository is public, so it holds the app's code only. **Never commit salaries, names, usernames, passwords or personal links.**

- The app: Vite, React and TypeScript, published to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`.
- The data: the private `salary` schema in the homework-tracker Supabase project. The browser can only call one function, `public.salary_api`, and it checks the sign-in every time. The script is `supabase/001_salary.sql`.
- `.env` holds the project address and its publishable key. Both are public by design.

## Work on it

```
npm ci
npm run dev
npm test
npm run build
```

## Monthly salaries

1. Settings: set the new period as current and leave it hidden. Write the year on both sides when it crosses a year, such as `DEC 2026-JAN 2027`.
2. Salaries: "Add a whole period" and paste the approved rows. Columns: ID (or leave it blank and write the exact name), Name, Period, Department / Task, Amount, Note, Chats, Chat Rate. Deductions are negative. A period that already has lines is refused.
3. Overview: compare the total and read "Worth checking", then press "Show to assistants".

## Manager login

It is made in the Supabase SQL editor. The result shows a temporary password once:

```sql
select * from salary.issue_account('ADMIN');
```
