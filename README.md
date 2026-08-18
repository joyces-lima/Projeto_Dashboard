# ☀️ Por onde começo hoje? — Dashboard Pessoal

> Dashboard de início de dia integrado com Gmail e Google Calendar, desenvolvido por **Joyce S. Lima**.

---

## 🚀 Sobre o projeto

**"Por onde começo hoje?"** é um dashboard pessoal que exibe, logo ao abrir o navegador, um resumo do seu dia de trabalho em tempo real:

- 📧 **Emails não lidos** na caixa de entrada do Gmail (contagem exata via Labels API)
- 📅 **Reuniões do dia** com horários, duração e destaque para o próximo evento
- 📊 **Gráfico semanal** com o volume de emails recebidos nos últimos 7 dias
- ⏱️ **Estimativa de leitura** baseada na quantidade de emails pendentes
- 🌙 **Saudação dinâmica** (Bom dia / Boa tarde / Boa noite) com nome e foto do usuário

---

## 🤖 Feito com Vibecoding

Este projeto foi desenvolvido com a técnica de **Vibecoding** — uma forma de criar software colaborando com Inteligência Artificial em linguagem natural, sem escrever o código manualmente linha por linha.

A ideia central do Vibecoding é descrever **o que você quer** e deixar a IA construir a solução, enquanto você itera, direciona e aprende no processo.

> _"Vibecoding is the art of building software through conversation with AI."_

Todo o HTML, CSS e JavaScript deste dashboard foi gerado e refinado por meio de conversas com IA, como parte do aprendizado prático do curso abaixo.

---

## 🎓 PrograMaria Sprint IA no trabalho

Este projeto foi criado como atividade prática do curso:

**[PrograMaria Sprint: IA no trabalho](https://www.programaria.org/)**
Oferecido por **PrograMaria** — organização referência em tecnologia e diversidade.

O sprint propõe o uso de ferramentas de IA generativa para aumentar a produtividade no trabalho do dia a dia, explorando desde automações simples até projetos como este dashboard.

---

## 🛠️ Tecnologias utilizadas

| Tecnologia | Uso |
|---|---|
| **HTML5** | Estrutura semântica da página |
| **CSS3** | Estilização, animações e layout responsivo |
| **JavaScript (ES6+)** | Lógica de autenticação e integração com APIs |
| **Google Identity Services (GIS)** | Autenticação OAuth 2.0 |
| **Gmail API** | Leitura de e-mails não lidos |
| **Google Calendar API** | Eventos do dia |
| **Chart.js** | Gráfico de volume semanal de emails |
| **localStorage** | Persistência de sessão entre recarregamentos |

---

## 📁 Estrutura de arquivos

```
Projeto_Dashboard/
├── index.html    → Estrutura HTML da página
├── style.css     → Todos os estilos e animações
├── script.js     → Lógica JavaScript e integração com Google APIs
└── README.md     → Este arquivo
```

---

## ⚙️ Como executar localmente

1. **Clone ou baixe** os arquivos do projeto
2. **Configure o Google Cloud Console:**
   - Crie um projeto em [console.cloud.google.com](https://console.cloud.google.com)
   - Ative as APIs: **Gmail API**, **Google Calendar API** e **Google People API**
   - Crie um **Client ID OAuth 2.0** do tipo "Aplicativo da Web"
   - Adicione `http://localhost:8000` como origem JavaScript autorizada
3. **Substitua o `CLIENT_ID`** no arquivo `script.js` pelo seu próprio
4. **Sirva os arquivos** com um servidor local:
   ```bash
   python -m http.server 8000
   ```
5. Acesse **[http://localhost:8000](http://localhost:8000)** no navegador

---

## 🔐 Privacidade

- Nenhum dado é enviado para servidores externos além das APIs do Google
- A leitura das APIs é feita **localmente no navegador**
- O token de acesso é armazenado no `localStorage` do próprio navegador e expira em **1 hora**
- O botão de logout revoga o token no servidor do Google e limpa todos os dados salvos

---

## 👩‍💻 Autora

**Joyce S. Lima**
Projeto desenvolvido como parte do aprendizado em IA aplicada ao trabalho.

---

*Feito com 💜 e muita conversa com IA — PrograMaria Sprint IA no trabalho, 2026.*
