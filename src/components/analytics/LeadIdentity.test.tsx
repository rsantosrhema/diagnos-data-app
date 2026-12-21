// @vitest-environment jsdom
import React, { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

const { identifyLeadMock, readStoredLeadMock } = vi.hoisted(() => ({
  identifyLeadMock: vi.fn(),
  readStoredLeadMock: vi.fn(),
}));

vi.mock("@/lib/analytics/client", () => ({
  identifyLead: (leadId: string) => identifyLeadMock(leadId),
}));

vi.mock("@/lib/lead-storage", () => ({
  readStoredLead: () => readStoredLeadMock(),
}));

import { LeadIdentity } from "./LeadIdentity";

const VALID_LEAD_ID = "550e8400-e29b-41d4-a716-446655440000";

const STORED_LEAD = {
  leadId: VALID_LEAD_ID,
  name: "Ana Souza",
  email: "ana@empresa.com",
  company: "Empresa Exemplo",
  role: "Diretora de Dados",
};

beforeEach(() => {
  identifyLeadMock.mockReset();
  readStoredLeadMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("LeadIdentity", () => {
  it("chama identifyLead uma única vez por montagem com o leadId armazenado, mesmo em StrictMode", () => {
    readStoredLeadMock.mockReturnValue(STORED_LEAD);

    const { container } = render(
      <StrictMode>
        <LeadIdentity />
      </StrictMode>,
    );

    expect(identifyLeadMock).toHaveBeenCalledTimes(1);
    expect(identifyLeadMock).toHaveBeenCalledWith(VALID_LEAD_ID);
    expect(container.innerHTML).toBe("");
  });

  it("não chama identifyLead quando não há lead armazenado", () => {
    readStoredLeadMock.mockReturnValue(null);

    const { container } = render(<LeadIdentity />);

    expect(identifyLeadMock).not.toHaveBeenCalled();
    expect(container.innerHTML).toBe("");
  });

  it("não chama identifyLead quando o leadId armazenado está vazio", () => {
    readStoredLeadMock.mockReturnValue({ ...STORED_LEAD, leadId: "" });

    render(<LeadIdentity />);

    expect(identifyLeadMock).not.toHaveBeenCalled();
  });

  it("renderiza null e não acessa nome, e-mail, empresa nem cargo do lead", () => {
    const lead = {
      get leadId() {
        return VALID_LEAD_ID;
      },
      get name(): string {
        throw new Error("nome não deveria ser lido");
      },
      get email(): string {
        throw new Error("e-mail não deveria ser lido");
      },
      get company(): string {
        throw new Error("empresa não deveria ser lida");
      },
      get role(): string {
        throw new Error("cargo não deveria ser lido");
      },
    };
    readStoredLeadMock.mockReturnValue(lead);

    let container: HTMLElement | undefined;
    expect(() => {
      container = render(<LeadIdentity />).container;
    }).not.toThrow();

    expect(identifyLeadMock).toHaveBeenCalledTimes(1);
    expect(identifyLeadMock).toHaveBeenCalledWith(VALID_LEAD_ID);
    expect(container?.innerHTML).toBe("");
  });

  it("não repete o identify em re-render e identifica de novo só em nova montagem", () => {
    readStoredLeadMock.mockReturnValue(STORED_LEAD);

    const { rerender, unmount } = render(<LeadIdentity />);
    rerender(<LeadIdentity />);

    expect(identifyLeadMock).toHaveBeenCalledTimes(1);

    unmount();
    render(<LeadIdentity />);

    expect(identifyLeadMock).toHaveBeenCalledTimes(2);
    expect(identifyLeadMock).toHaveBeenNthCalledWith(2, VALID_LEAD_ID);
  });
});
