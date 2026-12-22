## REMOVED Requirements

### Requirement: Shortcut-to-Steam-app-ID mapping

**Reason**: The QAM mapping interaction is shared by all mapped shortcut features and is no longer
owned by the Community-tab capability.

**Migration**: Use the `shortcut-mapping-search` capability for shortcut selection, Steam
application discovery, mapping confirmation, persistence, and removal requirements. Community
continues consuming the resulting mappings without changing its tab behavior.
