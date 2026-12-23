# Publicar o AB Gestão numa VPS

Tudo roda em Docker num servidor só: aplicação, banco PostgreSQL, HTTPS
automático (Caddy + Let's Encrypt) e backup diário. O CI do GitHub sobe esse
mesmo pacote a cada push para garantir que ele funciona.

## 1. Servidor

- Ubuntu 22.04 ou 24.04, **2 GB de RAM** ou mais (1 GB funciona com swap, veja abaixo).
- Pode ser uma VPS gratuita (ex.: Oracle Cloud "Always Free") ou paga.
- Libere as portas **80** e **443** no firewall do provedor.
  Na Oracle Cloud, libere também na "Security List" da rede e no próprio servidor:
  ```bash
  sudo iptables -I INPUT 6 -p tcp --dport 80 -j ACCEPT
  sudo iptables -I INPUT 6 -p tcp --dport 443 -j ACCEPT
  sudo netfilter-persistent save
  ```
- **Não use um servidor que já roda outro sistema nas portas 80/443** sem ajustar o
  proxy dos dois.

### Conferência de arquivos com antivírus

Para ativar o ClamAV interno, reserve memória adicional para o antivírus e
inclua o segundo arquivo nas operações de publicação e atualização.

```bash
docker compose --env-file .env.producao -f compose.producao.yml -f compose.antivirus.yml up -d --build
```

O serviço atualiza suas próprias assinaturas. Enquanto estiver iniciando ou
sem responder, o sistema recusa novos anexos. Não exponha a porta 3310 na
internet. Sem o complemento, a aplicação verifica formato, estrutura e tamanho
dos arquivos, sem executar o antivírus. Anexos antigos não são reprocessados.

## 2. Endereço (domínio)

Crie um endereço apontando para o IP do servidor. Gratuito: **duckdns.org**
(ex.: `abgestao.duckdns.org`). Com domínio próprio, crie um registro **A** para o IP.

## 3. Instalar o Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # saia e entre de novo no SSH
```

Servidor com 1 GB de RAM: crie 2 GB de swap antes do primeiro build.
```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 4. Baixar o sistema e configurar

```bash
git clone https://github.com/IgorAucar/ab-gestao.git
cd ab-gestao
cp .env.producao.example .env.producao
nano .env.producao
```

Preencha:
- `DOMINIO` — o endereço do passo 2.
- `POSTGRES_PASSWORD` — gere com `openssl rand -hex 24`.
- `WHATSAPP_*` — deixe vazio por enquanto (modo de teste). Ver `docs/WHATSAPP.md`.

> Repositório privado: use um token de acesso do GitHub no lugar da senha ao
> clonar, ou uma "deploy key" só de leitura.

## 5. Subir

```bash
docker compose -f compose.producao.yml --env-file .env.producao up -d --build
```

O primeiro build leva alguns minutos. Para acompanhar:
```bash
docker compose -f compose.producao.yml ps
docker compose -f compose.producao.yml logs -f app
```

## 6. Primeiro acesso (faça logo em seguida)

Abra `https://SEU-DOMINIO`. O sistema mostra a **configuração inicial**: crie o
acesso do **Neto** (administrador). Enquanto ninguém fizer isso, qualquer pessoa
com o endereço poderia criar o administrador — por isso, faça na hora.

Depois, como Neto:
1. **Usuários:** cadastrar Bruno (Operacional), Carol (Orçamento) e Josy (RH, se
   for ter acesso). Informar o WhatsApp do Neto e marcar "receber avisos".
2. **Novo contrato:** DNIT, limite R$ 900.000,00, 20 meses, data de início.
3. **Equipe:** pagamentos fixos (Bruno no 5º dia útil e no dia 20, Carol e Josy
   no 5º dia útil) com os valores.

## Atualizar para uma versão nova

```bash
cd ab-gestao
git pull
docker compose -f compose.producao.yml --env-file .env.producao up -d --build
```

As migrações do banco rodam sozinhas antes da aplicação subir.

## Backups

- Um backup ao ligar e depois a cada 24 horas, na pasta `backups/` do servidor:
  `banco_DATA.dump` (banco) e `anexos_DATA.tar.gz` (fotos, notas, comprovantes).
  Ficam os últimos 14 dias.
- **Copie os backups para fora do servidor** de vez em quando (se o servidor
  sumir, os backups somem junto). Do seu computador:
  ```bash
  scp -r usuario@IP-DO-SERVIDOR:ab-gestao/backups ./backups-ab
  ```

Restaurar um backup do banco:
```bash
docker compose -f compose.producao.yml --env-file .env.producao exec -T db \
  pg_restore -U ab -d ab_gestao --clean --if-exists < backups/banco_DATA.dump
```

Restaurar os anexos:
```bash
docker compose -f compose.producao.yml --env-file .env.producao run --rm -T \
  -v "$PWD/backups:/b" --entrypoint sh app -c "tar -xzf /b/anexos_DATA.tar.gz -C /app/uploads"
```

## Problemas comuns

- **Site não abre / certificado não sai:** o domínio ainda não aponta para o IP,
  ou as portas 80/443 estão fechadas. Veja `docker compose ... logs caddy`.
- **Build parou por falta de memória:** crie o swap (passo 3).
- **Avisos do WhatsApp:** a rotina já roda sozinha de hora em hora (8h às 20h de
  Manaus). Situação e erros aparecem na tela **WhatsApp**.
