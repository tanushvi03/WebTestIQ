Feature: Login
  As a WebTestIQ user
  I want to log in to the platform
  So that I can access the testing dashboard

  Background:
    Given I am on the login page

  Scenario: Empty credentials show validation errors
    When I submit the login form without entering any credentials
    Then I should see a validation error for the email field
    And I should see a validation error for the password field

  Scenario: Invalid credentials show an error message
    When I enter email "nobody@example.com" and password "wrongpass"
    And I submit the login form
    Then I should see an error message indicating invalid credentials

  Scenario: A new visitor creates an account
    When I create an account named "Cucumber User" with a new email and password "cucumber-pass-1"
    Then I should be redirected to the dashboard
    And I should see the dashboard heading "Dashboard"

  Scenario: The demo button logs in without an account
    When I click "Try the demo"
    Then I should be redirected to the dashboard
    And I should see the dashboard heading "Dashboard"

  Scenario: Login state persists across page reload
    When I click "Try the demo"
    Then I should be redirected to the dashboard
    When I reload the page
    Then I should still be on the dashboard

  Scenario: Logout returns to login page
    Given I am logged in as demo user
    When I click the logout button
    Then I should be redirected to the login page

  Scenario: Unauthenticated access to dashboard redirects to login
    When I navigate directly to the dashboard URL
    Then I should be redirected to the login page
