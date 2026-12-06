# Offline Storefront Implementation Plan

> **For agentic workers** Use test-driven development and verify each task against the real application.

**Goal** Deliver a repeatable shopping workflow with a shopper-approved, idempotent cart write.

**Architecture** One loopback-only Next.js app serves storefront routes, a real Streamable HTTP MCP endpoint, and the React UI. SQLite persists shopper sessions, catalogue data, pending actions and receipts.

**Tech stack** React, Next.js App Router, TypeScript, Node.js, SQLite, the official TypeScript MCP SDK, Playwright.

**Spec** [Offline storefront design](../specs/2026-12-07-offline-storefront-design.md)

## Global constraints

Original code and synthetic data only. Keep credentials, local database files and test output out of Git. Keep the repository private. Run the core without model credentials or external services.

## Review focus

Check the strict price boundary, zero inventory, the ownership boundary, cancellation, approval retry and concurrent replay. Confirm the narrow layout has no horizontal overflow.

## 1. Script the end-to-end behavior

- [x] Add Playwright tests for the storefront and tool boundary in `tests/`. Use the official MCP client and the actual HTTP route.
- [x] Run the tests and verify that they fail against the scaffold.
- [x] Use a fresh SQLite file for each test server and an isolated browser session for each scenario.

## 2. Implement the real tool boundary

- [x] Add the database, shopper session, tool contracts and MCP route in `lib/` and `app/api/`. Use SQLite to commit the receipt and cart change together.
- [x] Add the scripted driver and the storefront request routes. The chat endpoint returns search results or an action proposal. The decision endpoint calls the write tool after approval.
- [x] Verify tool calls reject missing approval and different sessions. Verify concurrent replays return one receipt.

## 3. Implement and verify the shopper demo

- [x] Add the responsive storefront in `app/`, with search results, confirmation, cancellation, cart and a visible retry.
- [x] Run type checks, the production build and all Playwright projects. Record the actual browser and viewport evidence in the README.
- [x] Use the personal noreply identity and verify the private remote.
