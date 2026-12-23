import { defineConfig } from "sanity"
import { presentationTool } from "sanity/presentation"
import { structureTool } from "sanity/structure"
import { sanityEnv } from "./src/sanity/env"
import { presentationResolve } from "./src/sanity/presentation"
import { schemaTypes } from "./src/sanity/schemaTypes"
import { structure } from "./src/sanity/structure"

/**
 * Builds the Sanity Studio configuration from environment variables so any user
 * can bind their own Sanity project ID and dataset (staging/production).
 */
export function buildSanityStudioConfig(
  projectId = sanityEnv.projectId || "unconfigured",
  dataset = sanityEnv.dataset || "production"
) {
  return defineConfig({
    name: "halden-health-studio",
    title: sanityEnv.studioTitle,
    basePath: "/studio",
    projectId,
    dataset,
    schema: {
      types: schemaTypes,
    },
    plugins: [
      structureTool({ structure }),
      presentationTool({
        resolve: presentationResolve,
        previewUrl: {
          previewMode: {
            enable: "/api/draft-mode/enable",
          },
        },
      }),
    ],
  })
}

export default buildSanityStudioConfig()
