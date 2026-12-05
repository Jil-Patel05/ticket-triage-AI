INSERT INTO teams (name) VALUES
  ('Identity and Access'),
  ('Billing'),
  ('Engineering'),
  ('SRE and Infrastructure'),
  ('Customer Support');

INSERT INTO categories (code, name, default_team_id)
SELECT category.code, category.name, teams.id
FROM (VALUES
  ('LOGIN_AUTH', 'Login and authentication', 'Identity and Access'),
  ('ACCOUNT_MANAGEMENT', 'Account and permissions', 'Identity and Access'),
  ('BILLING', 'Billing and payments', 'Billing'),
  ('BUG', 'Bug or unexpected behavior', 'Engineering'),
  ('INTEGRATION_API', 'Integrations and API', 'Engineering'),
  ('OUTAGE_PERFORMANCE', 'Outage and performance', 'SRE and Infrastructure'),
  ('FEATURE_REQUEST', 'Feature request', 'Customer Support'),
  ('GENERAL_QUESTION', 'General question', 'Customer Support')
) AS category(code, name, team_name)
JOIN teams ON teams.name = category.team_name;
