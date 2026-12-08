# Safety Module

Responsible for interaction rules and the shared safety rule engine used consistently across:

- The personalized questionnaire (`/quiz`)
- Cart validation (side cart drawer and `/cart`)
- The standalone interaction checker (`/tools/interactions`)

Rules cover age gating (18+), pregnancy/breastfeeding cautions, medication interactions, allergies, and known conditions. Every removed or flagged product includes a plain-language reason.
