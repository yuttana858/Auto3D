# Auto3D 1.0.1 candidate

File import reuses the parsed model and builds the session display once. The loading indicator distinguishes file reading, scene preparation, saved-session unpacking, converted GLB download and parsing, and geometry generation. Scene rebuilds skip the hidden-part scan when no parts are hidden and use one traversal when needed.

| Flow | Work to time in the browser |
| --- | --- |
| Local and URL imports | File reads and format parsing, mesh and texture conversion, viewport upload. A large single mesh can still block the main thread. |
| Saved sessions | File read, synchronous archive unpack and validation, scene rebuild. |
| Cloud CAD | Upload and server conversion separately from artifact download, GLB parsing and scene insertion. Server stage progress already exists. |
| Packaging and Primary Products | Local geometry and material preparation separately from scene display. |
| Molded Pulp and 3Dstudio | Existing module worker work separately from final scene insertion. |
| AI | Existing provider task progress separately from importing the completed creation. |

Visible sessions still verify every 30 seconds. Focus and visibility events share the current verification and a one-second duplicate window. Signed-out tabs keep saved-session restoration. The CAD controller still reconciles pending jobs on its existing schedule.

Validation during preparation covered JavaScript syntax a parsed-only loader fixture, and a session replacement fixture covering success and rollback. A build and browser timing run remain pending because the cloud workspace did not become available. Follow the repository’s local-first draft CI process.
