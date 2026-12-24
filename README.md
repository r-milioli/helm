# Helm

Aplicativo desktop Windows para gestão de clientes, contas e perfis do **ixBrowser**.

## Fase 1

Console operacional do ixBrowser (API local) + cadastro mínimo de clientes/contas com vínculo a perfis.

### Stack

- Electron + React + TypeScript (Vite)
- Persistência local JSON (schema híbrido: settings, clients, accounts, job_queue)
- API HTTP local do ixBrowser (`127.0.0.1:53200`)

### Como rodar

```bash
cd apps/desktop
npm install
npm run dev
```

Pré-requisito: ixBrowser aberto, com API local habilitada.

### Gerar o aplicativo para Windows

Antes de cada `dist`, atualize a versão. Sem isso o instalador sai com o mesmo nome da distribuição anterior e sobrescreve o executável.

```bash
cd apps/desktop
npm run bump
npm run dist
```

O `bump` incrementa o último número (`0.1.0` → `0.1.1`) em `package.json` e `package-lock.json`. Também aceita `minor`, `major` ou uma versão explícita:

```bash
npm run bump -- minor
npm run bump -- 0.3.0
```

Os arquivos saem em `apps/desktop/release`, com a versão no nome:

- `Helm-<versão>-setup-x64.exe` — instalador
- `Helm-<versão>-portable-x64.exe` — versão portátil, para copiar em outra máquina

O ícone do executável, da janela e dos atalhos usa a logo do Helm.

### Estrutura

- `apps/desktop` — aplicativo Electron
- `systen/` — PRD e design system de referência
- `img/` — assets da marca
