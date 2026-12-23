import { documentSchemaTypes } from "./documents"
import { objectSchemaTypes } from "./objects"

/**
 * Complete Sanity Studio schema registry for Halden Health editorial content
 * and Medusa-synced product pages.
 */
export const schemaTypes = [...objectSchemaTypes, ...documentSchemaTypes]
