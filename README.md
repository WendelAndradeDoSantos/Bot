# AuraBot BTC - Guia de Instalação na Azure (VPS)

Este guia explica como rodar o seu robô de trading na **Microsoft Azure** (Virtual Machine) para operação 24/7.

## 1. Configuração da Rede na Azure (CRÍTICO)
Para que você consiga acessar o painel do robô pelo navegador, você precisa abrir a porta no Firewall da Azure:
1. Vá no **Portal da Azure** > Sua Máquina Virtual.
2. No menu lateral, clique em **Networking** (ou Networking settings).
3. Clique em **Inbound port rules** > **Add inbound port rule**.
4. Configure assim:
   - **Destination port ranges**: `3000`
   - **Protocol**: `TCP`
   - **Action**: `Allow`
   - **Name**: `AllowBotPort`
5. Clique em **Add**.

## 2. Preparação do Ambiente no Linux (Ubuntu)
Acesse sua VM via SSH e execute:
```bash
# Atualizar sistema e instalar Node.js
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Instalar gerenciador de processos
sudo npm install -g pm2
```

## 3. Transferindo o Bot
1. No AI Studio, clique em **Download ZIP**.
2. Extraia os arquivos e envie para a Azure (use um programa chamado **WinSCP** ou **FileZilla**).

## 4. Instalação e Build de Produção
Na pasta do bot na Azure:
```bash
# Instalar dependências
npm install

# Gerar os arquivos do Painel Visual
npm run build
```

## 5. Configuração das Variáveis (.env)
Crie o arquivo `.env` na pasta raiz:
```env
BINANCE_API_KEY=sua_chave_real
BINANCE_API_SECRET=seu_segredo_real
GEMINI_API_KEY=sua_chave_ia
```

## 6. Iniciando para Valer
```bash
# Iniciar o servidor usando tsx (para ler o arquivo .ts direto)
pm2 start "npx tsx server.ts" --name "aura-bot"

# Garantir que ele ligue sozinho se a Azure reiniciar
pm2 save
pm2 startup
```

---
**Dica de Acesso:**
Após ligar, você acessa seu bot pelo navegador usando: `http://IP-DA-SUA-AZURE:3000`

---
*AuraBot BTC Core - Desenvolvido para Traders Profissionais.*
