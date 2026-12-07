import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MunicipioCombobox } from "./MunicipioCombobox";

const TODOS = ["Caruaru", "Olinda", "Recife", "São Lourenço da Mata", "Goiana"];
const RMR = ["Olinda", "Recife", "São Lourenço da Mata"];

function Campo({ inicial = "" }: { inicial?: string }) {
  const [v, setV] = useState(inicial);
  return <MunicipioCombobox id="m" value={v} onChange={setV} municipios={TODOS} rmr={RMR} />;
}

describe("MunicipioCombobox", () => {
  it("abre com a RMR primeiro e marca com selo", () => {
    render(<Campo />);
    fireEvent.focus(screen.getByRole("combobox"));
    const itens = screen.getAllByRole("option").map((o) => o.textContent);
    expect(itens.slice(0, 3).every((t) => /RMR$/.test(t ?? ""))).toBe(true);
    expect(itens[3]).toBe("Caruaru");
  });
  it("busca sem acento, escolhe com Enter e avisa que o bairro é obrigatório", () => {
    render(<Campo />);
    const c = screen.getByRole("combobox");
    fireEvent.change(c, { target: { value: "sao lou" } });
    fireEvent.keyDown(c, { key: "Enter" });
    expect((c as HTMLInputElement).value).toBe("São Lourenço da Mata");
    expect(screen.getByText(/informe o bairro/i)).toBeTruthy();
  });
  it("fora da RMR avisa que não há bairro; limpar esvazia", () => {
    render(<Campo inicial="goiana" />);
    const c = screen.getByRole("combobox");
    fireEvent.change(c, { target: { value: "Goiana" } });
    fireEvent.keyDown(c, { key: "Escape" });
    expect(screen.getByText(/não se registra bairro/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Limpar município"));
    expect((c as HTMLInputElement).value).toBe("");
  });
  it("texto que não é município mostra o aviso e a lista vazia", () => {
    render(<Campo />);
    const c = screen.getByRole("combobox");
    fireEvent.change(c, { target: { value: "Atlantis" } });
    expect(screen.getByText(/Nenhum município de Pernambuco/)).toBeTruthy();
    fireEvent.keyDown(c, { key: "Escape" });
    expect(screen.getByText(/Escolha um município da lista/)).toBeTruthy();
  });
});
