# Exact matching rules

The parser output is matched against saved cases only after the server has queried
those cases under the authenticated user's ownership scope.

- Key: normalized case type + case number + year.
- Leading zeroes in the numeric case number are normalized.
- Party-name similarity is never used as a match key.
- More than one saved row for the same normalized key is ambiguous and is not auto-matched.
- No match means only that the case was not found in this board.
- This matcher explicitly does not authorize hearing-date writes.
