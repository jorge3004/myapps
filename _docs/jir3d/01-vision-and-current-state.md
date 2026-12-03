# JIR3D: Product Vision and Current State

**Status:** Draft for review

**Scope:** JIR3D and its relationship to the broader application ecosystem

## Vision

Make 3D printing more accessible in Mexico by helping people find useful designs, prepare them for printing, and learn to use affordable 3D printers with less technical experience.

JIR3D is the first proposed product in a broader ecosystem, currently called `myapps`. The ecosystem may provide shared capabilities such as accounts and permissions for JIR3D and future applications. The ecosystem name and branding are not yet decided.

The [shared platform](../platform/01-vision-and-current-state.md) is itself a product to define, particularly because applications depend on its identity and permission capabilities. Its vision, user journeys, and requirements should be documented separately while coordinating the boundaries and dependencies with JIR3D.

## People and pilot

The initial audience includes small businesses and professionals, private schools, homeschooling families, and other trusted individuals. Their needs may differ: businesses may need practical parts, while schools and families may use printing for learning and projects.

The owner already has equipment for an initial pilot and plans to lend printers to trusted participants or support participants who have their own. The owner plans to provide setup and initial training, with the level of ongoing support to be determined.

The initial pilot is intended to focus on filament printing with PLA. The owner has ordered a resin printer for future testing; resin support is not yet a pilot capability. ABS and resin may be explored later with suitable equipment, processes, and safety requirements.

The pilot should help answer:

- Can beginners print independently after initial training?
- Will schools use 3D printing regularly?
- For small businesses, when is printing in-house preferable to ordering finished parts?

Pilot size, duration, success criteria, and support arrangements remain to be decided. Evaluation should consider setup and training time, material use, failed prints, maintenance, support, and the cost and convenience of alternatives.

### Early customer experience

The owner has already helped a potential pilot participant who works in physiotherapy obtain a requested part. After using an AI tool to identify the part from a photo, the owner found a design on Thingiverse, printed it, and delivered it; the recipient responded positively. The participant had previously ordered similar parts online and experienced cost and delivery delays.

The owner identified two examples for further discussion: [Richelli's 3D Thumb](https://www.thingiverse.com/thing:4501770) and [Physiotherapy Richelli tool_2](https://www.thingiverse.com/thing:2249403). Both pages list the [Creative Commons Attribution 4.0 license](https://creativecommons.org/licenses/by/4.0/). This license does not resolve other potential rights or establish suitability for a particular use; those still require review.

## Intended experience

The target journey is to search for or select a suitable design, add it to a cart for preparation, start a print once it is ready, and monitor its progress. Users should be able to pause, resume, or cancel as appropriate. An administrator should be able to manage and monitor supported printers.

In the owner's previous workflow, after a client selected a model and added it to the cart, the owner downloaded and sliced the design, uploaded the resulting G-code, and tested the print on the owner's printer. This hands-on preparation is intended to reduce the technical work required of the client. A successful test does not guarantee a successful or safe print on another printer: compatibility, printer condition, material, and setup still matter.

The proposed pilot keeps this assisted preparation and testing. Operators would provide in-person setup and training, supported by simple instructional videos, and could manage access if separately authorized as Access Managers. Participants and operators would share printer-readiness checks and basic print controls, with actions recorded. Specific permissions and readiness criteria remain to be defined.

Thingiverse is the intended initial model source, subject to API availability, terms, and individual model rights. Additional sources, image-assisted search, a repository of original models, AI-generated models, and self-service slicing are future possibilities to research, not established pilot capabilities.

The platform and its applications are intended to support at least English and Spanish. The initial language behavior and translation scope still need to be defined.

The owner is considering supplying printers and material to pilot participants and charging a small amount for successful prints, initially paid in cash and tracked manually. Bank transfers and prepaid credit are possible later options. Pricing, the definition of a successful print, cancellations, and a future service model for customers with their own printers remain open decisions.

## Current state

The implementations described below are now [archived](../../archive/README.md). The new `apps/jir3d` directory is an empty starting point, not a working application.

### Original JIR3D

The original GitHub project is organized as a repository with separate submodules for components including React, Node, and OctoPrint. The owner reports an existing printer dashboard, OctoPrint plugin, Thingiverse integration, and model-search screen, and reports having tested the system with an Ender 3 printer using PLA.

The [historical JIR3D analysis](archive/notas_3dprinting.md) describes the original components and printing flow. Their precise current behavior and completeness still need to be verified against the relevant repository versions.

### Archived `myapps` work

The archived project has a central backend for applications, users, and permissions, alongside a 3D-printing backend, an initial printer dashboard, an OctoPrint plugin, and a Thingiverse backend integration. See the [implementation notes](../notas/notas_3dprinting_implementacion.md).

The [pending list](../PENDIENTES.md) identifies remaining work, including a model-search screen in the new frontend, persistent printer storage, per-printer permissions, and testing the new plugin with a real OctoPrint installation. The original JIR3D test does not by itself establish that the newer integration has been tested on a real printer.

These notes are a starting point, not a complete audit. Current functionality and the end-to-end search-to-print flow require verification before release.

## Design and development approach

Before coding, establish the first-release requirements, user journeys, visual direction, technical design, data model, and test and pilot plan. Documents are working artifacts and may be updated as decisions and evidence change.

The planned design process includes exploring the existing experience, defining a color palette and typography, and using Google Stitch to explore redesigned screens before implementation. What to retain, improve, or replace remains an outcome of the assessment, not a predetermined rewrite.

## Risks and open decisions

- Previously exposed credentials are identified in the [pending list](../PENDIENTES.md); they should be rotated before deployment.
- The pilot needs clear printer safety, supervision, and support arrangements, particularly when children are involved.
- Supported printers, materials, model sources, licensing, slicing, and print-readiness checks remain to be defined.
- Claims about the suitability of printed parts, especially for medical or patient-contact use, require appropriate validation and review.
- Hosting, operating costs, product branding, and the long-term role of the shared ecosystem remain to be evaluated.

## Future opportunity

A separate architecture application could let users explore building models and estimate materials and labor. Its audience, requirements, and feasibility have not yet been established and are outside the first JIR3D pilot.
