import type {
  IAuthModuleService,
  ICustomerModuleService,
  IEventBusModuleService,
} from "@medusajs/framework/types"
import {
  AuthEvents,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import {
  StepResponse,
  WorkflowResponse,
  createStep,
  createWorkflow,
} from "@medusajs/framework/workflows-sdk"
import { recordPrivacyAuditLog } from "../../modules/privacy/audit"

export type ChangeCustomerPasswordInput = {
  customer_id: string
  current_password: string
  new_password: string
}

const changeCustomerPasswordStep = createStep(
  "change-customer-password",
  async (input: ChangeCustomerPasswordInput, { container }) => {
    const customerModule = container.resolve<ICustomerModuleService>(
      Modules.CUSTOMER
    )
    const authModule = container.resolve<IAuthModuleService>(Modules.AUTH)

    const customer = await customerModule.retrieveCustomer(input.customer_id)
    const email = customer?.email?.trim().toLowerCase()
    if (!email) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        "Customer account email could not be resolved."
      )
    }

    const authResult = await authModule.authenticate("emailpass", {
      url: "/store/customers/me/password",
      headers: {},
      query: {},
      body: {
        email,
        password: input.current_password,
      },
      protocol: "https",
    })

    if (!authResult.success || !authResult.authIdentity) {
      throw new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "Current password is incorrect."
      )
    }

    const updateResult = await authModule.updateProvider("emailpass", {
      entity_id: email,
      password: input.new_password,
    })

    if (!updateResult.success || !updateResult.authIdentity) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        updateResult.error || "Unable to update password."
      )
    }

    try {
      const eventBus = container.resolve<IEventBusModuleService>(
        Modules.EVENT_BUS,
        { allowUnregistered: true }
      )
      if (eventBus?.emit) {
        await eventBus.emit({
          name: AuthEvents.CREDENTIALS_UPDATED,
          data: {
            auth_identity_id: updateResult.authIdentity.id,
            provider: "emailpass",
          },
        })
      }
    } catch {
      // Non-fatal event emit failure
    }

    await recordPrivacyAuditLog(container, {
      actor_type: "customer",
      actor_id: input.customer_id,
      action: "auth.password_changed",
      entity_type: "customer",
      entity_id: input.customer_id,
      after_state: { updated: true },
    })

    return new StepResponse({ updated: true })
  }
)

/**
 * Verifies the customer's current emailpass credentials before updating to a new password.
 */
export const changeCustomerPasswordWorkflow = createWorkflow(
  "change-customer-password",
  function (input: ChangeCustomerPasswordInput) {
    const result = changeCustomerPasswordStep(input)
    return new WorkflowResponse(result)
  }
)
