import { describe, it, expect, vi } from "vitest";
import { createLeadService, LeadServiceError } from "./lead-service";
import type { PaisCode } from "@/lib/geo/countries";
import type { Subdivision } from "./localidades-service";
import type { LeadRepository } from "@/lib/repository/lead-repo";
import type { AnalyticsEmitter } from "@/lib/analytics/server";

function mockLeadRepo(overrides: Partial<LeadRepository> = {}): LeadRepository {
  return {
    findById: vi.fn(),
    findByEmail: vi.fn(),
    findByEmailAndStatus: vi.fn(),
    create: vi.fn(),
    updateStatus: vi.fn(),
    updateLocation: vi.fn(),
    findAll: vi.fn(),
    findNameAndEmail: vi.fn(),
    findProfileById: vi.fn(),
    updateBusinessInfo: vi.fn(),
    updateCompanyIdentifiers: vi.fn(),
    ...overrides,
  };
}


type LocalidadesSource = {
  listSubdivisions(pais: PaisCode): Promise<Subdivision[]>;
  listCities(pais: PaisCode, codigo: string): Promise<string[]>;
};

function unavailableLocalidades(): LocalidadesSource {
  return {
    listSubdivisions: vi.fn().mockRejectedValue(new Error("fonte indisponível")),
    listCities: vi.fn().mockRejectedValue(new Error("fonte indisponível")),
  };
}

function createService(deps: {
  leadRepo: LeadRepository;
  localidades?: LocalidadesSource;
  analytics?: AnalyticsEmitter;
}) {
  return createLeadService({
    leadRepo: deps.leadRepo,
    localidades: deps.localidades ?? unavailableLocalidades(),
    ...(deps.analytics ? { analytics: deps.analytics } : {}),
  });
}

describe("LeadService", () => {
  describe("createLead", () => {
    it("creates a new lead and returns its id", async () => {
      const create = vi.fn().mockResolvedValue("lead-new");
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue(null),
          create,
        }),
      });

      const result = await service.createLead({
        name: "João",
        company: "Corp",
        phone: "12345678",
        email: "joao@corp.com",
        role: "CTO",
        city: "São Paulo",
        state: "SP",
      });

      expect(result).toEqual({ ok: true, leadId: "lead-new" });
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ email: "joao@corp.com" }),
      );
    });

    it("persists city and state when creating a new lead", async () => {
      const create = vi.fn().mockResolvedValue("lead-new");
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue(null),
          create,
        }),
      });

      await service.createLead({
        name: "João",
        company: "Corp",
        phone: "12345678",
        email: "joao@corp.com",
        role: "CTO",
        city: "São Paulo",
        state: "SP",
      });

      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ city: "São Paulo", state: "SP" }),
      );
    });

    it("forwards city and state exactly, preserving accents and compound names", async () => {
      const create = vi.fn().mockResolvedValue("lead-new");
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue(null),
          create,
        }),
      });

      await service.createLead({
        name: "João",
        company: "Corp",
        phone: "12345678",
        email: "joao@corp.com",
        role: "CTO",
        city: "São José do Rio Preto",
        state: "SP",
      });

      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ city: "São José do Rio Preto", state: "SP" }),
      );
    });

    it("reuses existing lead when status is not concluido", async () => {
      const create = vi.fn();
      const updateLocation = vi.fn().mockResolvedValue(undefined);
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue({
            id: "lead-existing",
            status: "token_gerado",
          }),
          create,
          updateLocation,
        }),
      });

      const result = await service.createLead({
        name: "João",
        company: "Corp",
        phone: "12345678",
        email: "joao@corp.com",
        role: "CTO",
        city: "São Paulo",
        state: "SP",
      });

      expect(result).toEqual({ ok: true, leadId: "lead-existing" });
      expect(create).not.toHaveBeenCalled();
      expect(updateLocation).toHaveBeenCalledWith("lead-existing", {
        city: "São Paulo",
        state: "SP",
        stateName: null,
        pais: "BR",
      });
    });

    it("updates the location of a reused pending lead and returns the same leadId", async () => {
      const updateLocation = vi.fn().mockResolvedValue(undefined);
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue({
            id: "lead-existing",
            status: "pendente",
            city: "Rio de Janeiro",
            state: "RJ",
          }),
          updateLocation,
        }),
      });

      const result = await service.createLead({
        name: "João",
        company: "Corp",
        phone: "12345678",
        email: "joao@corp.com",
        role: "CTO",
        city: "Campinas",
        state: "SP",
      });

      expect(result).toEqual({ ok: true, leadId: "lead-existing" });
      expect(updateLocation).toHaveBeenCalledTimes(1);
      expect(updateLocation).toHaveBeenCalledWith("lead-existing", {
        city: "Campinas",
        state: "SP",
        stateName: null,
        pais: "BR",
      });
    });

    it("rejects lead already concluido", async () => {
      const updateLocation = vi.fn();
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue({
            id: "lead-done",
            status: "concluido",
          }),
          updateLocation,
        }),
      });

      await expect(
        service.createLead({
          name: "João",
          company: "Corp",
          phone: "12345678",
          email: "joao@corp.com",
          role: "CTO",
          city: "São Paulo",
          state: "SP",
        }),
      ).rejects.toMatchObject({ status: 409 });
      expect(updateLocation).not.toHaveBeenCalled();
    });

    it("throws LeadServiceError 500 when updating the location of a pending lead fails", async () => {
      const create = vi.fn();
      const updateLocation = vi
        .fn()
        .mockRejectedValue(new Error("update failed"));
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue({
            id: "lead-existing",
            status: "pendente",
          }),
          create,
          updateLocation,
        }),
      });

      const error: unknown = await service
        .createLead({
          name: "João",
          company: "Corp",
          phone: "12345678",
          email: "joao@corp.com",
          role: "CTO",
          city: "São Paulo",
          state: "SP",
        })
        .catch((err: unknown) => err);

      expect(error).toBeInstanceOf(LeadServiceError);
      expect(error).toMatchObject({
        status: 500,
        message: "Erro ao salvar cadastro",
      });
      expect(create).not.toHaveBeenCalled();
    });

    it("race on unique constraint: reuses pending lead", async () => {
      const error = Object.assign(new Error("duplicate"), { code: "23505" });
      const updateLocation = vi.fn();
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi
            .fn()
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ id: "lead-race", status: "pendente" }),
          create: vi.fn().mockRejectedValue(error),
          updateLocation,
        }),
      });

      const result = await service.createLead({
        name: "João",
        company: "Corp",
        phone: "12345678",
        email: "joao@corp.com",
        role: "CTO",
        city: "São Paulo",
        state: "SP",
      });

      expect(result).toEqual({ ok: true, leadId: "lead-race" });
      expect(updateLocation).toHaveBeenCalledWith("lead-race", {
        city: "São Paulo",
        state: "SP",
        stateName: null,
        pais: "BR",
      });
    });

    it("race on unique constraint: 500 when updating the raced lead location fails", async () => {
      const error = Object.assign(new Error("duplicate"), { code: "23505" });
      const updateLocation = vi.fn().mockRejectedValue(new Error("db down"));
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi
            .fn()
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ id: "lead-race", status: "pendente" }),
          create: vi.fn().mockRejectedValue(error),
          updateLocation,
        }),
      });

      await expect(
        service.createLead({
          name: "João",
          company: "Corp",
          phone: "12345678",
          email: "joao@corp.com",
          role: "CTO",
          city: "São Paulo",
          state: "SP",
        }),
      ).rejects.toMatchObject({
        status: 500,
        message: "Erro ao salvar cadastro",
      });
    });

    it("race on unique constraint: 409 when lead is concluido", async () => {
      const error = Object.assign(new Error("duplicate"), { code: "23505" });
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi
            .fn()
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ id: "lead-done", status: "concluido" }),
          create: vi.fn().mockRejectedValue(error),
        }),
      });

      await expect(
        service.createLead({
          name: "João",
          company: "Corp",
          phone: "12345678",
          email: "joao@corp.com",
          role: "CTO",
          city: "São Paulo",
          state: "SP",
        }),
      ).rejects.toMatchObject({ status: 409 });
    });

    it("normalizes email to lowercase", async () => {
      const create = vi.fn().mockResolvedValue("lead-new");
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue(null),
          create,
        }),
      });

      await service.createLead({
        name: "João",
        company: "Corp",
        phone: "12345678",
        email: "JOAO@CORP.COM",
        role: "CTO",
        city: "São Paulo",
        state: "SP",
      });

      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ email: "joao@corp.com" }),
      );
    });

    it("persiste o país informado e state nulo ao criar lead estrangeiro", async () => {
      const create = vi.fn().mockResolvedValue("lead-new");
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue(null),
          create,
        }),
      });

      await service.createLead({
        name: "Ana",
        company: "Acme",
        phone: "12345678",
        email: "ana@acme.com",
        role: "CTO",
        city: "Toronto",
        state: null,
        stateName: null,
        pais: "CA",
      });

      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ city: "Toronto", state: null, pais: "CA" }),
      );
    });

    it("usa BR quando o país é omitido ao criar lead", async () => {
      const create = vi.fn().mockResolvedValue("lead-new");
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue(null),
          create,
        }),
      });

      await service.createLead({
        name: "João",
        company: "Corp",
        phone: "12345678",
        email: "joao@corp.com",
        role: "CTO",
        city: "São Paulo",
        state: "SP",
      });

      expect(create).toHaveBeenCalledWith(expect.objectContaining({ pais: "BR" }));
    });

    it("grava o país do lead pendente reutilizado", async () => {
      const updateLocation = vi.fn().mockResolvedValue(undefined);
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue({
            id: "lead-existing",
            status: "pendente",
          }),
          updateLocation,
        }),
      });

      const result = await service.createLead({
        name: "Ana",
        company: "Acme",
        phone: "12345678",
        email: "ana@acme.com",
        role: "CTO",
        city: "Toronto",
        state: null,
        stateName: null,
        pais: "CA",
      });

      expect(result).toEqual({ ok: true, leadId: "lead-existing" });
      expect(updateLocation).toHaveBeenCalledWith("lead-existing", {
        city: "Toronto",
        state: null,
        stateName: null,
        pais: "CA",
      });
    });

    it("grava o país no caminho de corrida 23505", async () => {
      const error = Object.assign(new Error("duplicate"), { code: "23505" });
      const updateLocation = vi.fn().mockResolvedValue(undefined);
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi
            .fn()
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce({ id: "lead-race", status: "pendente" }),
          create: vi.fn().mockRejectedValue(error),
          updateLocation,
        }),
      });

      await service.createLead({
        name: "Ana",
        company: "Acme",
        phone: "12345678",
        email: "ana@acme.com",
        role: "CTO",
        city: "Toronto",
        state: null,
        stateName: null,
        pais: "CA",
      });

      expect(updateLocation).toHaveBeenCalledWith("lead-race", {
        city: "Toronto",
        state: null,
        stateName: null,
        pais: "CA",
      });
    });

    it("e-mail concluído continua 409 sem gravar país", async () => {
      const updateLocation = vi.fn();
      const service = createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue({ id: "lead-done", status: "concluido" }),
          updateLocation,
        }),
      });

      await expect(
        service.createLead({
          name: "Ana",
          company: "Acme",
          phone: "12345678",
          email: "ana@acme.com",
          role: "CTO",
          city: "Toronto",
          state: null,
          pais: "CA",
        }),
      ).rejects.toMatchObject({ status: 409 });
      expect(updateLocation).not.toHaveBeenCalled();
    });
  });
});

describe("LeadService — analytics (ANL-11, ANL-12)", () => {
  function fakeAnalytics(overrides: Partial<AnalyticsEmitter> = {}): AnalyticsEmitter {
    return {
      emit: vi.fn().mockResolvedValue(undefined),
      ...overrides,
    };
  }

  function baseParams(overrides: Record<string, unknown> = {}) {
    return {
      name: "João",
      company: "Corp",
      phone: "12345678",
      email: "joao@corp.com",
      role: "CTO",
      city: "São Paulo",
      state: "SP",
      ...overrides,
    };
  }

  it("lead novo emite lead_created com leadId e pais do lead", async () => {
    const analytics = fakeAnalytics();
    const service = createService({
      leadRepo: mockLeadRepo({
        findByEmail: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue("lead-new"),
      }),
      analytics,
    });

    const result = await service.createLead(baseParams());

    expect(result).toEqual({ ok: true, leadId: "lead-new" });
    expect(analytics.emit).toHaveBeenCalledTimes(1);
    expect(analytics.emit).toHaveBeenCalledWith("lead_created", {
      leadId: "lead-new",
      data: { pais: "BR" },
    });
  });

  it("lead novo estrangeiro emite lead_created com o código ISO do país", async () => {
    const analytics = fakeAnalytics();
    const service = createService({
      leadRepo: mockLeadRepo({
        findByEmail: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue("lead-ca"),
      }),
      analytics,
    });

    await service.createLead(
      baseParams({ email: "ana@acme.com", city: "Toronto", state: null, pais: "CA" }),
    );

    expect(analytics.emit).toHaveBeenCalledWith("lead_created", {
      leadId: "lead-ca",
      data: { pais: "CA" },
    });
  });

  it("lead pendente reutilizado não emite evento", async () => {
    const analytics = fakeAnalytics();
    const service = createService({
      leadRepo: mockLeadRepo({
        findByEmail: vi.fn().mockResolvedValue({
          id: "lead-existing",
          status: "pendente",
        }),
        updateLocation: vi.fn().mockResolvedValue(undefined),
      }),
      analytics,
    });

    const result = await service.createLead(baseParams());

    expect(result).toEqual({ ok: true, leadId: "lead-existing" });
    expect(analytics.emit).not.toHaveBeenCalled();
  });

  it("e-mail concluído (409) não emite evento", async () => {
    const analytics = fakeAnalytics();
    const service = createService({
      leadRepo: mockLeadRepo({
        findByEmail: vi.fn().mockResolvedValue({
          id: "lead-done",
          status: "concluido",
        }),
      }),
      analytics,
    });

    await expect(service.createLead(baseParams())).rejects.toMatchObject({
      status: 409,
    });
    expect(analytics.emit).not.toHaveBeenCalled();
  });

  it("corrida 23505 reutilizando lead pendente não emite evento", async () => {
    const analytics = fakeAnalytics();
    const error = Object.assign(new Error("duplicate"), { code: "23505" });
    const service = createService({
      leadRepo: mockLeadRepo({
        findByEmail: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ id: "lead-race", status: "pendente" }),
        create: vi.fn().mockRejectedValue(error),
        updateLocation: vi.fn().mockResolvedValue(undefined),
      }),
      analytics,
    });

    await service.createLead(baseParams());

    expect(analytics.emit).not.toHaveBeenCalled();
  });

  it("não aguarda a promessa do emissor para retornar", async () => {
    const analytics = fakeAnalytics({
      emit: vi.fn(() => new Promise<void>(() => {})),
    });
    const service = createService({
      leadRepo: mockLeadRepo({
        findByEmail: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue("lead-new"),
      }),
      analytics,
    });

    await expect(service.createLead(baseParams())).resolves.toEqual({
      ok: true,
      leadId: "lead-new",
    });
    expect(analytics.emit).toHaveBeenCalledTimes(1);
  });

  it("emissor que lança de forma síncrona não altera o retorno", async () => {
    const analytics = fakeAnalytics({
      emit: vi.fn(() => {
        throw new Error("emissor quebrado");
      }),
    });
    const service = createService({
      leadRepo: mockLeadRepo({
        findByEmail: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue("lead-new"),
      }),
      analytics,
    });

    await expect(service.createLead(baseParams())).resolves.toEqual({
      ok: true,
      leadId: "lead-new",
    });
  });

  it("emissor que rejeita não altera o retorno", async () => {
    const analytics = fakeAnalytics({
      emit: vi.fn().mockRejectedValue(new Error("emissor fora do ar")),
    });
    const service = createService({
      leadRepo: mockLeadRepo({
        findByEmail: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue("lead-new"),
      }),
      analytics,
    });

    await expect(service.createLead(baseParams())).resolves.toEqual({
      ok: true,
      leadId: "lead-new",
    });
    await Promise.resolve();
  });
});

describe("LeadService validação de localidade (LOC-20..23)", () => {
  const AR_SUBS: Subdivision[] = [{ codigo: "B", nome: "Buenos Aires" }];
  const AR_CITIES = ["La Plata", "Bahía Blanca", "San Isidro"];

  function arBase(pais: PaisCode = "AR") {
    return {
      name: "Ana",
      company: "Acme",
      phone: "12345678",
      email: "ana@acme.com",
      role: "CTO",
      city: "La Plata",
      state: "B" as string | null,
      pais,
    };
  }

  function localidades(overrides: Partial<LocalidadesSource> = {}): LocalidadesSource {
    return {
      listSubdivisions: vi.fn().mockResolvedValue(AR_SUBS),
      listCities: vi.fn().mockResolvedValue(AR_CITIES),
      ...overrides,
    };
  }

  function serviceWith(source: LocalidadesSource, repoOverrides: Partial<LeadRepository> = {}) {
    const create = vi.fn().mockResolvedValue("lead-new");
    const updateLocation = vi.fn().mockResolvedValue(undefined);
    return {
      create,
      updateLocation,
      service: createService({
        leadRepo: mockLeadRepo({
          findByEmail: vi.fn().mockResolvedValue(null),
          create,
          updateLocation,
          ...repoOverrides,
        }),
        localidades: source,
      }),
    };
  }

  it("checa o status concluido antes de resolver a localização", async () => {
    const listSubdivisions = vi.fn().mockResolvedValue(AR_SUBS);
    const { service } = serviceWith(
      localidades({ listSubdivisions }),
      { findByEmail: vi.fn().mockResolvedValue({ id: "lead-done", status: "concluido" }) },
    );

    await expect(
      service.createLead({ ...arBase(), state: "X" }),
    ).rejects.toMatchObject({ status: 409 });

    expect(listSubdivisions).not.toHaveBeenCalled();
  });

  it("grava stateName nulo quando o cliente manda nome sem estado (fonte falhou)", async () => {
    const { create, service } = serviceWith(
      localidades({ listSubdivisions: vi.fn().mockRejectedValue(new Error("down")) }),
    );

    await service.createLead({
      ...arBase(),
      state: null,
      stateName: "Buenos Aires",
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ state: null, stateName: null }),
    );
  });

  it("aceita lead estrangeiro sem estado quando o cliente sinaliza estadoIndisponivel", async () => {
    const { create, service } = serviceWith(localidades());

    await service.createLead({
      ...arBase(),
      state: null,
      estadoIndisponivel: true,
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        city: "La Plata",
        state: null,
        stateName: null,
        pais: "AR",
      }),
    );
  });

  it("rejeita estadoIndisponivel no Brasil com 400", async () => {
    const brSubs: Subdivision[] = [{ codigo: "SP", nome: "São Paulo" }];
    const { create, service } = serviceWith(
      localidades({ listSubdivisions: vi.fn().mockResolvedValue(brSubs) }),
    );

    await expect(
      service.createLead({
        ...arBase("BR"),
        state: null,
        estadoIndisponivel: true,
      }),
    ).rejects.toMatchObject({
      status: 400,
      message: "Informe o estado",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("grava o nome canônico da subdivisão ignorando o stateName do cliente", async () => {
    const { create, service } = serviceWith(localidades());

    await service.createLead({ ...arBase(), stateName: "Outro" });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ state: "B", stateName: "Buenos Aires" }),
    );
  });

  it("rejeita estado fora da lista do país com 400", async () => {
    const { create, service } = serviceWith(localidades());

    await expect(service.createLead({ ...arBase(), state: "X" })).rejects.toMatchObject({
      status: 400,
      message: "Estado inválido para o país",
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("rejeita lead sem estado quando a lista do país carrega", async () => {
    const { service } = serviceWith(localidades());

    await expect(service.createLead({ ...arBase(), state: null })).rejects.toMatchObject({
      status: 400,
      message: "Informe o estado",
    });
  });

  it("aceita cidade sem acento e sem caixa e grava o nome canônico", async () => {
    const { create, service } = serviceWith(localidades());

    await service.createLead({ ...arBase(), city: "la plata" });

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ city: "La Plata" }));
  });

  it("rejeita cidade fora da lista do estado com 400", async () => {
    const { service } = serviceWith(localidades());

    await expect(service.createLead({ ...arBase(), city: "Atlantis" })).rejects.toMatchObject({
      status: 400,
      message: "Cidade inválida para o estado",
    });
  });

  it("aceita cidade fora da lista quando cityManual é true fora do Brasil", async () => {
    const { create, service } = serviceWith(localidades());

    await service.createLead({ ...arBase(), city: "Atlantis", cityManual: true });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ city: "Atlantis", state: "B", stateName: "Buenos Aires" }),
    );
  });

  it("rejeita cityManual no Brasil com 400", async () => {
    const brSubs: Subdivision[] = [{ codigo: "SP", nome: "São Paulo" }];
    const { service } = serviceWith(
      localidades({ listSubdivisions: vi.fn().mockResolvedValue(brSubs) }),
    );

    await expect(
      service.createLead({
        ...arBase("BR"),
        state: "SP",
        city: "Atlantis",
        cityManual: true,
      }),
    ).rejects.toMatchObject({ status: 400, message: "Selecione a cidade da lista" });
  });

  it("aceita estado e stateName do cliente quando a fonte de subdivisões falha", async () => {
    const { create, service } = serviceWith(
      localidades({ listSubdivisions: vi.fn().mockRejectedValue(new Error("down")) }),
    );

    await service.createLead({ ...arBase(), state: "b", stateName: "Buenos Aires" });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ state: "b", stateName: "Buenos Aires" }),
    );
  });

  it("aceita a cidade do cliente quando a fonte de cidades falha", async () => {
    const { create, service } = serviceWith(
      localidades({ listCities: vi.fn().mockRejectedValue(new Error("down")) }),
    );

    await service.createLead({ ...arBase(), city: "La  Plata" });

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ city: "La  Plata" }));
  });

  it("grava state e stateName nulos quando o país não tem subdivisões", async () => {
    const { create, service } = serviceWith(
      localidades({ listSubdivisions: vi.fn().mockResolvedValue([]) }),
    );

    await service.createLead({ ...arBase(), state: "B", stateName: "Outro" });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ state: null, stateName: null }),
    );
  });

  it("grava os valores resolvidos no lead pendente reutilizado", async () => {
    const { create, updateLocation, service } = serviceWith(localidades(), {
      findByEmail: vi.fn().mockResolvedValue({ id: "lead-existing", status: "pendente" }),
    });

    const result = await service.createLead({ ...arBase(), city: "la plata" });

    expect(result).toEqual({ ok: true, leadId: "lead-existing" });
    expect(create).not.toHaveBeenCalled();
    expect(updateLocation).toHaveBeenCalledWith("lead-existing", {
      city: "La Plata",
      state: "B",
      stateName: "Buenos Aires",
      pais: "AR",
    });
  });
});
