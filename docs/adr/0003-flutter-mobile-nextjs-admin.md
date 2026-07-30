# ADR 0003: Flutter mobile and Next.js administration

- Status: Accepted
- Date: 2026-07-30

## Context

Customer and runner experiences target mobile devices, while internal operations require a
web application.

## Decision

Both mobile apps use Flutter and share small local Dart packages. Internal operations use
Next.js with the App Router and strict TypeScript. Phase 0 supplies neutral bootstraps only
and selects no state management, routing, networking, code generation, or UI library.

## Consequences

Mobile foundations can be shared without coupling the two products. The admin application
can use server and client rendering capabilities later without committing Phase 0 to a
dashboard design.
