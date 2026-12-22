## ADDED Requirements

### Requirement: Order Sentinel-backed visible unlocked highlights by unlock time

The system SHALL present visible unlocked achievements supplied by Sentinel to the native Your Stuff summary in descending valid unlock-time order.

#### Scenario: Several visible achievements have valid unlock times

- **WHEN** Sentinel supplies two or more visible unlocked achievements with positive unlock timestamps
- **THEN** the native Your Stuff highlight collection SHALL list the later unlock before the earlier unlock

#### Scenario: Unlock timestamps are missing, zero, or equal

- **WHEN** visible unlocked achievements have missing, zero, or equal unlock timestamps
- **THEN** their relative order SHALL remain the public catalog order
- **AND** they SHALL follow achievements with a valid positive unlock timestamp

#### Scenario: Non-summary achievement collections are built

- **WHEN** the system builds the full achievement route or locked and hidden preview collections
- **THEN** it SHALL preserve their existing order
