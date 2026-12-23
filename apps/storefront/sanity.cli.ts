import { defineCliConfig } from "sanity/cli"
import { sanityEnv } from "./src/sanity/env"

/**
 * Sanity CLI configuration reading project ID and dataset from environment variables.
 */
export default defineCliConfig({
  api: {
    projectId: sanityEnv.projectId,
    dataset: sanityEnv.dataset,
  },
})
