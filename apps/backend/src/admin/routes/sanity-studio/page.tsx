import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Button, Container, Heading, Text } from "@medusajs/ui"
import { useEffect, useState } from "react"
import { adminScienceFetch } from "../../_lib/science-api"

/**
 * Medusa Admin sidebar destination linking directly to the embedded Sanity Studio
 * on the storefront.
 */
const SanityStudioSidebarPage = () => {
  const [studioUrl, setStudioUrl] = useState("http://localhost:8000/studio")
  const [configured, setConfigured] = useState<boolean | null>(null)

  useEffect(() => {
    void adminScienceFetch<{
      integrations: {
        sanity: { studio_url: string; configured: boolean }
      }
    }>("/admin/integrations?limit=1")
      .then((res) => {
        setStudioUrl(res.integrations.sanity.studio_url)
        setConfigured(res.integrations.sanity.configured)
      })
      .catch(() => {
        setConfigured(false)
      })
  }, [])

  return (
    <Container className="space-y-4 p-6">
      <Heading level="h1">Sanity Studio</Heading>
      <Text size="small" className="text-ui-fg-subtle">
        Edit landing pages, goal explainers, science articles, glossary terms,
        FAQs, legal pages, and product editorial sections in Sanity Studio.
      </Text>
      {configured === false ? (
        <Text size="small" className="text-ui-fg-subtle">
          Note: Set Sanity project credentials in your backend and storefront
          env files to activate live CMS sync and Studio sign-in.
        </Text>
      ) : null}
      <div className="flex flex-wrap gap-3 pt-2">
        <a href={studioUrl} target="_blank" rel="noopener noreferrer">
          <Button size="small" variant="primary" type="button">
            Launch Sanity Studio ({studioUrl})
          </Button>
        </a>
        <a href="/app/integrations">
          <Button size="small" variant="secondary" type="button">
            View Sync Logs &amp; Integrations
          </Button>
        </a>
      </div>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Sanity Studio",
})

export default SanityStudioSidebarPage
