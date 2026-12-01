# System Roles and Access Overview

**Status:** Draft overview for review

This diagram summarizes the shared platform and JIR3D pilot roles in one view. It describes intended behavior, not verified implementation. The [platform PRD](platform/03-pilot-prd.md) and [JIR3D PRD](jir3d/03-pilot-prd.md) are the sources for detailed requirements and open decisions.

```mermaid
flowchart TB
    Person["Person with a shared account"]

    subgraph Platform["Shared platform"]
        Admin["Platform Administrator<br/>Shared accounts and administration<br/>within assigned authority"]
        WorkspaceManager["Workspace Manager<br/>Membership and dashboard<br/>within an assigned workspace"]
        Workspace["Workspace<br/>Optional shared group or organization"]
        Admin -->|"Manages within authority"| PlatformScope["Platform-wide administration"]
        WorkspaceManager -->|"Manages within authority"| Workspace
    end

    subgraph JIR3D["JIR3D application"]
        AccessManager["Access Manager<br/>Manages users and delegates<br/>within assigned authority"]
        Operator["Operator<br/>Prepares and tests jobs,<br/>provides training and support"]
        PrinterUser["Printer User<br/>Uses assigned printers<br/>with permitted actions"]
        Delegation["Delegation authority<br/>Authorized user, printer, and action"]
        AccessCheck["Effective access<br/>Separate JIR3D and printer/action grants;<br/>applicable restrictions take precedence"]
        Printer["Authorized printer<br/>View or control as permitted"]

        AccessManager -->|"Uses explicitly assigned authority"| Delegation
        Delegation -->|"Can grant or revoke<br/>within scope"| AccessCheck
        Operator -->|"Printer use requires authorization"| AccessCheck
        PrinterUser -->|"Printer use requires authorization;<br/>controls also require readiness"| AccessCheck
        AccessCheck -->|"Allows only authorized actions"| Printer
    end

    Person -->|"May hold"| Admin
    Person -->|"May hold"| WorkspaceManager
    Person -->|"May hold"| AccessManager
    Person -->|"May hold"| Operator
    Person -->|"May hold"| PrinterUser
    Admin -.->|"When authorized: assigns role<br/>and delegation authority"| AccessManager
    Admin -.->|"When authorized: assigns role"| Operator
    Workspace -.->|"May be associated;<br/>does not grant access"| Printer
```

## How to read it

- **Arrows do not represent a management hierarchy or automatic inheritance.** One person can hold multiple roles, each within its own scope.
- **Platform Administrator:** Application resources require explicit authorization. An appropriately authorized administrator can explicitly self-grant a specific resource; applicable restrictions still take precedence.
- **Workspace Manager:** Workspace management and membership do not automatically grant application access, application-management authority, or printer access. An individual may use JIR3D without a workspace.
- **Access Manager:** Authority to delegate an action is separate from permission to perform it. The manager's authority is limited by user, printer, and action; it does not automatically grant printer control. Access Managers cannot use this delegation authority to grant themselves printer actions.
- **Operator:** The role does not automatically grant printer access or authority to manage users. Readiness management requires separate authority for the printer. An Operator may separately hold the Access Manager role.
- **Printer User:** Viewing and individual control actions are separately authorized. Controls require the relevant training and readiness; Change filament is a separate permission and is not selected by default in the Trained Printer User preset.
- **Grants and restrictions:** Application access and printer access are separate. A role or another grant may provide permission, but an applicable individual restriction takes precedence. Removing one grant does not necessarily remove effective access.
- **Workspace association:** A printer may have at most one workspace in the pilot or none. Association does not grant workspace members printer access.

The platform owner, workspace members, participants, developers, and integration operators are people or responsibilities, not additional agreed roles in this diagram. Printer administrator responsibilities and roles in future applications remain undecided. Application credentials are separate from user roles.

## Still to decide

The PRDs remain drafts. Open items include the precise role permissions and enforcement boundary, training and readiness criteria, notification and audit details, safety arrangements, and other pilot decisions. See the open decisions in the [platform PRD](platform/03-pilot-prd.md#6-open-decisions) and [JIR3D PRD](jir3d/03-pilot-prd.md#7-open-decisions).
