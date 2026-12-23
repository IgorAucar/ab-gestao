# Ligar os avisos no WhatsApp

O sistema já manda os avisos de vencimento (7 dias e 1 dia antes de cada conta).
Enquanto a conta comercial do WhatsApp não é ligada, ele fica em **modo de teste**:
os avisos aparecem na tela **WhatsApp** como "simulados", sem envio.

Para ligar de verdade são necessárias três coisas da AB, e depois uma configuração
no servidor.

## O que a AB precisa providenciar

1. **Um número só para o sistema.** Um chip novo ou um número que **não** esteja em
   uso no aplicativo do WhatsApp (nem no WhatsApp Business do celular). O número
   vai mandar as mensagens; ninguém conversa por ele.
2. **Uma conta empresarial na Meta** (Meta Business / Gerenciador de Negócios),
   no nome da AB, com um e-mail que o Neto acesse.
3. **Forma de pagamento** cadastrada na conta do WhatsApp. A Meta cobra um valor
   pequeno por mensagem enviada (mensagens de "utilidade"); o valor exato aparece
   na tabela de preços da Meta para o Brasil.

## Passo a passo na Meta (feito uma vez, com o Neto)

1. Em **developers.facebook.com**, criar um app do tipo **Empresa (Business)** e
   adicionar o produto **WhatsApp**, ligado à conta empresarial da AB.
2. Em **WhatsApp → Configuração da API**, adicionar o número do sistema e
   confirmar com o código que chega por SMS ou ligação.
3. Anotar o **ID do número de telefone** (Phone number ID) que aparece nessa tela.
4. Gerar um **token permanente**: no Gerenciador de Negócios, em **Usuários do
   sistema**, criar um usuário do sistema (administrador), dar a ele acesso ao app
   e à conta do WhatsApp e gerar o token com as permissões
   `whatsapp_business_messaging` e `whatsapp_business_management`.
   (O token temporário da tela de testes vence em 24 horas: não usar.)
5. Em **Gerenciador do WhatsApp → Modelos de mensagem**, criar o modelo:
   - **Nome:** `lembrete_vencimento`
   - **Categoria:** Utilidade
   - **Idioma:** Português (BR)
   - **Corpo:**
     ```
     Lembrete AB Gestão: a conta {{1}} do contrato {{2}}, no valor de {{3}}, vence {{4}}. Se já foi paga, registre o pagamento no sistema para parar os avisos.
     ```
   - Exemplos para a aprovação: `Boleto da loja X`, `DNIT`, `R$ 3.200,00`,
     `amanhã (11/12/2026)`.
   - Enviar para aprovação e esperar ficar **Aprovado**.

## Configuração no servidor

No `.env` do servidor (ou nas variáveis da hospedagem):

```
WHATSAPP_TOKEN="<token permanente>"
WHATSAPP_PHONE_NUMBER_ID="<ID do número>"
WHATSAPP_MODELO="lembrete_vencimento"
WHATSAPP_IDIOMA="pt_BR"
```

E escolher quem dispara a rotina:

- **Servidor sempre ligado** (VPS, Railway, Render...): `AGENDADOR_INTERNO="true"`.
  A rotina roda de hora em hora, das 8h às 20h de Manaus.
- **Hospedagem sem servidor contínuo** (ex.: Vercel): definir `TAREFAS_CHAVE` com
  uma senha longa e configurar o agendador da hospedagem (ou um serviço como
  cron-job.org) para chamar algumas vezes por dia:
  ```
  GET https://<endereço do sistema>/api/tarefas/avisos-whatsapp
  Authorization: Bearer <TAREFAS_CHAVE>
  ```

A rotina nunca manda o mesmo aviso duas vezes, então rodar várias vezes por dia
é seguro.

## Conferir

1. Em **Usuários**, informar o WhatsApp do Neto e marcar **Receber avisos de
   vencimento no WhatsApp**.
2. Na tela **WhatsApp**, a situação deve mostrar **Conectado ao WhatsApp**.
3. Usar **Enviar teste** com o número do Neto: a mensagem deve chegar no celular.
4. Se der erro, a tela mostra a mensagem da Meta. Os mais comuns:
   - modelo não encontrado ou ainda não aprovado → conferir nome e aprovação;
   - token inválido ou vencido → gerar o token permanente (passo 4);
   - número sem pagamento cadastrado → cadastrar a forma de pagamento.

## Como conferir os envios

O modo de teste guarda simulações separadas dos avisos reais. Antes de cada
envio o sistema confere novamente o vencimento, o pagamento e o destinatário.
Se a reserva parar antes do envio, ela volta à fila depois de cinco minutos.
Recusas confirmadas permitem até três tentativas. Se o servidor não conseguir se
conectar ao WhatsApp, a mensagem não saiu: o sistema tenta de novo a cada rodada,
sem limite, enquanto o aviso ainda estiver no prazo.

Quando aparecer **Conferir envio**, veja no WhatsApp se a mensagem chegou.
Se não chegou, avise o destinatário manualmente. O sistema não repete um
envio duvidoso. A falta de resposta pode ocorrer depois da entrega.
Enquanto a conta não for paga nem vencer, o Início do administrador mostra
quantos avisos precisam dessa conferência.
