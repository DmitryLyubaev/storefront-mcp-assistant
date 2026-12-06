# TensorPass Catalogue Implementation Plan

**Goal** Add a separate, opt-in catalogue search panel and prove its MCP route is read-only.

**Architecture** Share the existing catalogue tool registration between MCP handlers. Mount the TensorPass browser client on demand and use the catalogue-only route with its built-in tool source.

**Tech stack** Existing Next.js, React, MCP SDK and Playwright, plus TensorPass AI Connect.

**Spec** [TensorPass catalogue design](../specs/2026-12-07-tensorpass-catalogue-design.md)

- [x] Add wallet-free tests that exercise real TensorPass tool discovery and search, direct write rejection, default-off behavior and opt-in panel layout.
- [x] Add a startup flag, the read-only route and the lazy React panel. Validate TensorPass's tool-result text before rendering catalogue cards.
- [x] Run the original tests, adapter tests, type checks and production build. Record the flag, test coverage and limitations in the README.
