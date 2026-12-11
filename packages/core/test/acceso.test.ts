import { describe, expect, it } from "vitest";
import { MODULOS, ROLES_INICIALES, moduloDeRuta, pinValido, puede } from "../src";

const rol = (id: string) => ROLES_INICIALES.find((r) => r.id === id)!;

describe("permisos", () => {
  it("cada ruta de la app cae en su módulo", () => {
    expect(moduloDeRuta("/")?.id).toBe("hoy");
    expect(moduloDeRuta("/compras/nuevo")?.id).toBe("compras");
    expect(moduloDeRuta("/fiados/Carla")?.id).toBe("fiados");
    expect(moduloDeRuta("/usuarios")).toBeNull();
  });
  it("el administrador puede todo y el vendedor solo lo suyo", () => {
    for (const m of MODULOS) expect(puede(rol("admin"), m.id, "editar")).toBe(true);
    expect(puede(rol("vendedor"), "vender", "editar")).toBe(true);
    expect(puede(rol("vendedor"), "stock", "ver")).toBe(true);
    expect(puede(rol("vendedor"), "stock", "editar")).toBe(false);
    expect(puede(rol("vendedor"), "cuentas")).toBe(false);
    expect(puede(null, "hoy")).toBe(false);
  });
  it("los roles iniciales solo usan niveles permitidos", () => {
    for (const r of ROLES_INICIALES) for (const m of MODULOS) expect(m.niveles).toContain(r.permisos[m.id]);
  });
  it("el PIN es de 4 a 6 números", () => {
    expect(pinValido("1234")).toBe(true);
    expect(pinValido("123")).toBe(false);
    expect(pinValido("12a4")).toBe(false);
  });
});
