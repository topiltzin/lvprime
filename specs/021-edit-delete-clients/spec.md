# Feature Specification: Edit and Delete Clients

**Feature Branch**: `021-edit-delete-clients`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "necesito que los usuarios tenga la opcion de eliminarlos cuando yo considere necesario, como los de prueba que estoy usando, tener opcion de eliminarlos, y tambien opcion de modificarlos por si tengo algun error y poderlo corregir"

## Clarifications

### Session 2026-12-08

- Q: Should several clients be deletable at once? → A: No, one at a time.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Coach deletes a client for good (Priority: P1)

The coach opens a client (for example a test one), chooses to delete them, sees what will be lost, confirms, and the client disappears completely: their data and their sign-in.

**Why this priority**: Test clients are cluttering the app now, and their email addresses cannot be reused while their sign-in exists.

**Independent Test**: Create a test client from a registration, give them a program and a sent questionnaire, delete them, and register the same email again from scratch.

**Acceptance Scenarios**:

1. **Given** a client, **When** the coach chooses delete, **Then** they are told what will be removed and must type the client's name to confirm.
2. **Given** a confirmed deletion, **When** it finishes, **Then** the client is gone from every list and they can no longer sign in, including in an already open session.
3. **Given** a deleted client, **When** the same person is added again with the same name and email, **Then** it works and nothing old reappears.
4. **Given** the confirmation step, **When** the coach cancels, **Then** nothing changes.

---

### User Story 2 - Coach corrects a client's details (Priority: P1)

The coach notices a typo in a client's name or email and corrects it from the client's page.

**Why this priority**: A wrong email means the client never receives their access.

**Independent Test**: Change a test client's name and sign-in email; the new name shows everywhere and the client signs in with the new email only.

**Acceptance Scenarios**:

1. **Given** a client, **When** the coach changes their name and saves, **Then** the new name appears in lists and on their page, with all their data intact.
2. **Given** a client with sign-in access, **When** the coach changes the email, **Then** the client signs in with the new email and the same password.
3. **Given** a client who has not set their own password yet, **When** the email is corrected, **Then** the coach can send the access email to the new address.
4. **Given** an email that belongs to another account, **When** the coach saves it, **Then** nothing changes and they are told why.

### Edge Cases

- A deletion fails halfway: the coach is told, and deleting again finishes the job.
- Two clients have similar or identical names: confirmation shows the email too.
- The client's training files also exist on the coach's computer: deleting in the app does not delete them, and publishing them again would recreate the client without access.
- The coach's own account can never be deleted or edited here.
- Archiving remains available for clients who stop but whose history should be kept.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The coach MUST be able to permanently delete any client, archived or not.
- **FR-002**: Deleting a client MUST remove their sign-in, profile, programs, nutrition plans, notes, session feedback, files, messages, assistant conversations, questionnaire answers and the registrations they came from.
- **FR-003**: Deletion MUST require typing the client's name, after showing what will be removed and that it cannot be undone.
- **FR-004**: Only the coach MUST be able to edit or delete; clients MUST NOT see these options.
- **FR-005**: The coach MUST be able to edit a client's name and sign-in email.
- **FR-006**: What the client fills in (registration details and questionnaire answers) MUST NOT be editable. It can still be deleted, as today.
- **FR-007**: After the coach corrects a client's email, access emails MUST go to the corrected address, even though the registration keeps what the client typed.
- **FR-008**: Editing MUST NOT send anything to the client by itself.

### Key Entities

- **Client**: profile, sign-in and everything recorded about their training.
- **Registration**: the plan sign-up as the person typed it; read-only, deletable.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The coach can delete a test client in under 30 seconds.
- **SC-002**: After deletion, none of that person's data is visible anywhere in the app and their email can be registered again.
- **SC-003**: The coach can correct a wrong name or email in under 1 minute, with no data lost.

## Assumptions

- Deletion is permanent, with no recycle bin; proof of payment stays in the coach's bank, not in the app.
- Correcting a name does not change the client page's web address.
- Only what the coach creates (the client's name and sign-in email) is editable (coach's decision, 2026-12-08). A mistake in an unpaid registration is solved by deleting it and registering again.
- Programs, nutrition plans and notes are already editable and are out of scope.
- Clients are deleted one at a time; there is no bulk deletion.
