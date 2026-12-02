# Auto3D 1.0.2 candidate

## Selection and keyboard

- In Select mode, left-drag with a mouse or pen draws a marquee. Shift, Ctrl or Cmd adds to the selection and Alt subtracts. The marquee uses projected object bounds, includes covered objects, and expands groups. The dedicated Rectangle select tool remains available.
- A blue outline follows the selected geometry without duplicating or recoloring its meshes. It uses a capped viewport mask and draws over obstructions so that selected objects remain identifiable. Video rendering omits the highlight.
- Tab and Shift+Tab use the browser's field order. Enter commits focused transform, material, CAD and animation fields or invokes their designated action. Native forms keep their existing submit behavior. AI text fields already use Enter to submit and Shift+Enter for a new line.
- Delete and Backspace act on the scene selection when focus is outside a field or modal. The focused CAD canvas handles its own path and draft-point deletion. Text fields retain native editing and text undo.

## Session history

The toolbar and Ctrl/Cmd+Z share the active session's history. Redo uses Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y. Object operations and existing module Apply and Generate actions already use this history. This release adds history for basic timeline settings, object and camera keyframes, user-data edits, and preserves the restored multi-selection after undoing deletion. Failed replay retains its entry for retry.

The session history covers changes in the workspace during the current session. Provider jobs, API side effects, library operations and app-wide preferences keep their own lifecycle.

Before release, verify outline legibility on thin and transparent models, marquee gestures alongside right-orbit and middle-pan, Tab order with expanded modules, and Undo immediately following Generate and Apply. Use the local-first draft CI workflow.
