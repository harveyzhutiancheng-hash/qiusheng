# 部署雾钟岛

这份文档适用于 [qiusheng](https://github.com/harveyzhutiancheng-hash/qiusheng)。前端是原生 HTML、CSS 和 JavaScript，图集已随仓库提供。联机服务单独运行，负责房间、人物状态、共享世界和存档。下面的方案不需要前端构建、数据库或额外的图片处理工具。

- [先在本机试跑](#先在本机试跑)
- [部署到 Linux](#部署到-linux)
- [验证联机](#验证联机)
- [更新和回滚](#更新和回滚)
- [备份和恢复](#备份和恢复)
- [排查问题](#排查问题)

## 先在本机试跑

离线单人可以直接双击根目录的 `index.html`。需要创建小队时，安装 Node.js 和 npm，再从终端运行以下命令。以下示例使用 Node.js 22。

```sh
git clone https://github.com/harveyzhutiancheng-hash/qiusheng.git
cd qiusheng
npm ci --prefix team --omit=dev --ignore-scripts
node team/server.cjs
```

打开 [本机游戏](http://127.0.0.1:8786/qiusheng/)。在同一目录的第二个终端运行以下检查。

```sh
curl -fsS http://127.0.0.1:8786/health
node deploy/check.cjs
```

健康检查返回 `fogbell/1`。第二条命令会创建一个测试房间，完成第二名玩家加入和重连。可再用两个独立浏览器配置，手动体验建造、递物资和救援。

本机服务绑定 `127.0.0.1`。在这个地址生成的邀请链接只能在同一台电脑上使用。只把前端放到静态托管平台，可以单人游玩。异地组队还需要下面的 WebSocket 服务。

## 部署到 Linux

示例环境为 Ubuntu 24.04、systemd、Nginx 和已配置好证书的独立域名。请把示例中的 `game.example.com` 换成你自己的网站。命令使用 Bash，在服务器上的同一个终端中依次执行。已有其他站点时，保留原来的站点文件。

| 对外或内部地址 | 用途 |
| --- | --- |
| `https://game.example.com/qiusheng/` | 游戏入口，自动转到 `/qiusheng/moth/` |
| `wss://game.example.com/qiusheng/team` | 小队连接，使用与页面相同的域名 |
| `http://127.0.0.1:8786/health` | 仅本机访问的健康检查 |
| `/opt/fogbell/releases/<提交号>/` | 各版本的前端、后端和部署文件 |
| `/opt/fogbell/current` | 指向当前版本的符号链接 |
| `/var/lib/fogbell-team/` | 小队存档和导出签名密钥，只有房间文件按离线时间过期 |

浏览器只连接 HTTPS 端口。外部不必开放 8786。客户端固定使用 `/qiusheng/team`，直接沿用示例路径最方便。

### 1. 准备环境

先确保域名已指向服务器，Nginx 能通过 HTTPS 打开该域名。若已有 HTTPS 站点，只需在现有的 `server` 块里引入游戏配置。准备好系统范围内可执行的 Node.js 22 和 npm，再执行以下命令。

```bash
sudo apt-get update
sudo apt-get install -y git nginx curl ca-certificates
node --version
npm --version
sudo install -d -m 0755 /opt/fogbell/releases /opt/fogbell/runtime /etc/fogbell
sudo ln -sfn "$(readlink -f "$(command -v node)")" /opt/fogbell/runtime/node
/opt/fogbell/runtime/node --version
```

[服务模板](../team/fogbell-team.service) 启用了 `ProtectHome=true`。如果 Node 位于个人家目录的版本管理器下面，请先改用系统目录中的 Node。检查 `readlink -f /opt/fogbell/runtime/node` 的结果。

### 2. 准备一个版本

用普通用户检出代码，安装锁定的运行依赖。下面的函数只准备文件，调用后会设置本次的 `release` 变量。服务和网站此时仍保持原样。

```bash
prepare_fogbell_release() {
  local source_dir revision
  source_dir="$(mktemp -d)" || return 1
  git clone --depth 1 --branch main https://github.com/harveyzhutiancheng-hash/qiusheng.git "$source_dir/qiusheng" || return 1
  cd "$source_dir/qiusheng" || return 1
  npm ci --prefix team --omit=dev --ignore-scripts || return 1
  node moth/tests/simulation.cjs || return 1
  node moth/tests/expansion.cjs || return 1
  node moth/tests/voyage.cjs || return 1
  node team/test.cjs || return 1
  node team/archive.test.cjs || return 1
  revision="$(git rev-parse HEAD)" || return 1
  release="/opt/fogbell/releases/$revision"
  if sudo test -e "$release"; then
    echo "版本目录已存在，请先确认完整性，再决定是否复用 $release"
    return 1
  fi
  sudo install -d -m 0755 "$release" || return 1
  sudo cp -R audio.js moth team deploy "$release/" || return 1
  sudo chmod -R a+rX "$release" || return 1
  printf '已准备 %s\n' "$release"
}

prepare_fogbell_release
```

正常时依次看到 15 项单人、7 项扩展内容、13 项航海与村落、8 项房间模拟、6 项房间回收和 4 项存档导入导出测试通过。任何一条报错都请先处理，避免切换到不完整的版本。临时检出目录可在验证完成后自行清理。代码、依赖和三档 WebP 已经在版本目录中，存档单独保管。

首次部署，创建当前版本链接。

```bash
sudo ln -s "${release:?请先准备版本}" /opt/fogbell/current
readlink -f /opt/fogbell/current
```

### 3. 启动房间服务

`FOG_ORIGIN` 取浏览器页面的源，只包含协议、主机和非默认端口。结尾不要加斜杠或 `/qiusheng`。下面把域名放进服务器本地的环境文件，换域名时只需改这个文件并重启服务。

```bash
printf '%s\n' 'FOG_ORIGIN=https://game.example.com' | sudo tee /etc/fogbell/team.env >/dev/null
sudo chmod 0600 /etc/fogbell/team.env
sudo install -m 0644 /opt/fogbell/current/team/fogbell-team.service /etc/systemd/system/fogbell-team.service
sudo systemd-analyze verify /etc/systemd/system/fogbell-team.service
sudo systemctl daemon-reload
sudo systemctl enable --now fogbell-team
sudo systemctl is-active fogbell-team
curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:8786/health
```

| 变量 | 行为 |
| --- | --- |
| `FOG_ORIGIN` | 未设置时启用本机静态预览，允许本机预览来源。设置后只接受指定来源的联机请求，前端交给 Nginx |
| `FOG_PORT` | 默认为 8786，改动后同步修改 Nginx 的 `proxy_pass` 和健康检查地址 |
| `FOG_WORLDS` | 本机默认为 `team/worlds/`。服务模板指定 `/var/lib/fogbell-team`，由 systemd 管理目录和权限 |

请运行一个房间服务实例，让同一座岛的所有成员连接到同一个进程。正常写盘时，最后一人离线就会释放内存中的世界和在线房间名额，15 分钟内归队会从磁盘恢复。部署到容器或使用打包版本时，用 `FOG_WORLDS` 指定独立、可写的持久目录，放在 `dist` 之外。

### 4. 配置 HTTPS 和 WebSocket

把 [Nginx 路由](../deploy/qiusheng.nginx.conf) 放到独立路径，避免它被当成顶层站点自动加载。

```bash
sudo install -m 0644 /opt/fogbell/current/deploy/qiusheng.nginx.conf /etc/fogbell/qiusheng.nginx.conf
```

在目标域名已有的 HTTPS `server { ... }` 内加入这一行。

```nginx
include /etc/fogbell/qiusheng.nginx.conf;
```

如果使用已有证书新建专用站点，可参考下面的完整示例。证书路径按实际位置填写。把站点文件放在 Nginx 实际加载的站点目录，已有同域名配置时只使用上面的 `include`。

```nginx
server {
    listen 80;
    server_name game.example.com;
    return 301 https://game.example.com$request_uri;
}

server {
    listen 443 ssl;
    server_name game.example.com;
    ssl_certificate     /etc/letsencrypt/live/game.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/game.example.com/privkey.pem;
    location = / { return 302 /qiusheng/; }
    include /etc/fogbell/qiusheng.nginx.conf;
    location / { return 404; }
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

路由仅开放游戏 HTML、样式、脚本和美术资源，原样转发浏览器的 `Origin` 和 WebSocket 升级请求。不要把整个 Git 仓库或存档目录当作网站根目录。页面初次加载使用 `deploy/webp/entry/`，进入游戏后按需要读取 `normal/` 和原尺寸 WebP。以 `.png` 结尾的线上图集请求会返回 `image/webp`，本地直接打开文件仍然使用 `moth/art/` 下的 PNG。

## 验证联机

可以从检出目录或已部署的目录发起验证。把地址换成自己的域名。

```bash
cd /opt/fogbell/current
node deploy/check.cjs https://game.example.com
```

脚本检查入口跳转、航海脚本、图集类型、私有目录限制、建房、入队、断开和归队。本机用 `FOG_WEBP=1` 启动服务时，检查命令也要带上该变量。它会创建一间独立的测试房，退出后按普通房间规则自动过期。两个 `OK` 都出现才说明网页和房间服务同时可用。

再用两个不同的浏览器配置或两台设备打开 `https://game.example.com/qiusheng/`。第一位玩家按 **T** 创建新小队，另一位用邀请链接或六位码和不同的昵称加入。确认人数显示为 **2/4**，两边走动后都能看到对方。按 **G** 铺一块木地板，刷新后检查座位、建筑和背包。想验证满员限制，可以在装有 Chrome 与 Playwright 的电脑上从源码目录运行以下命令。

```sh
python3 moth/tests/party.py https://game.example.com/qiusheng/moth/
```

该测试会打开多个独立的浏览器环境，包含横竖屏触控模拟。四人进房后，第五个新昵称应收到满员提示。再用干净的浏览器和原昵称接回队员，确认座位、位置、物资、建筑归属和角色一致。旧窗口下线后，自动重连不能抢回该角色。

想验证从造船到出海、四人登岛和签名存档导入，可以在本机用独立目录启动房间服务。先准备好 Chrome 和 Python Playwright，分别在两个终端执行以下命令。测试会创建临时小队和一份独立的导出密钥，不应使用生产存档目录。

```sh
# 终端一，记下输出的临时目录
test_worlds="$(mktemp -d)"
printf '%s\n' "$test_worlds"
FOG_WORLDS="$test_worlds" PORT=8796 FOG_WEBP=1 node team/server.cjs
```

```sh
# 终端二
FOG_WEBP=1 node deploy/check.cjs http://127.0.0.1:8796
python3 moth/tests/voyage.py http://127.0.0.1:8796/qiusheng/moth/
```

**邀请链接和昵称只适合在可信的小队中分享。** 同房间手动输入相同昵称就能接手角色，服务会更新该队员的归队凭证。自动断线重连仍需要有效凭证。测试时不要使用真实玩家的房间和昵称。

## 更新和回滚

更新前先做存档备份。重新执行第 2 节的函数定义和 `prepare_fogbell_release`。命令成功后，用同一个终端保存旧路径并切换。这里用临时符号链接完成原子替换，保留旧版本目录。

```bash
switch_fogbell_release() {
  local target="$1" pending="/opt/fogbell/current.next.$$"
  test -f "$target/team/server.cjs" && test -f "$target/moth/index.html" || return 1
  sudo ln -s "$target" "$pending" || return 1
  sudo mv -Tf "$pending" /opt/fogbell/current || return 1
  sudo systemctl restart fogbell-team || return 1
  curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:8786/health
}

previous="$(readlink -f /opt/fogbell/current)"
printf '%s\n' "$previous" | sudo tee /etc/fogbell/previous >/dev/null
switch_fogbell_release "${release:?请先准备版本}"
node /opt/fogbell/current/deploy/check.cjs https://game.example.com
```

前后端共用游戏规则，要从同一版本提供服务。重启会短暂断线，客户端会尝试归队。有页面逻辑改动时请玩家刷新。如果 Nginx 或 systemd 模板有改动，请对比当前配置，保留自己的域名和端口，再按第 3、4 节更新相应文件，分别执行 `daemon-reload`、服务重启和 `nginx -t` 后重载。

如果新版本验证失败，复用上面的切换函数切回上一版。

```bash
previous="$(sudo cat /etc/fogbell/previous)"
switch_fogbell_release "$previous"
node /opt/fogbell/current/deploy/check.cjs https://game.example.com
```

服务启动时会按当前规则清理过期房间，包括由旧版保存、已离线满 15 分钟的房间。首次更新前，务必保留一份独立的旧存档备份。回滚代码不会自动找回已清理的世界。

## 备份和恢复

单人进度保存在玩家浏览器里。小队服务在加入、离开、正常停服和世界运行期间保存进度，写入临时文件后原子替换。服务器通过 WebSocket 断开事件和心跳判断离线。最后一名成员离线后，世界停止推进，**连续无人在线满 15 分钟**就清理房间、存档和临时文件。期间任何成员成功接入都会取消清理，再次全员离线时重新计时。打开菜单但仍在线的队员算作在线。断网后可能要等心跳检测到连接中断才开始计时。世界文件含玩家资料，备份应放在受限目录，避免提交到仓库。

### 小队导出文件

组队面板中的「导出存档」会下载一份 `.fogbell` 文件。它包含全队的角色、昵称、背包、村落和海上进度，去掉了原房间码和登录凭证。文件使用 HMAC-SHA256 签名，没有加密，请只交给信任的队友。文件最大 192 KiB，解压后最大 1 MiB。导入时会校验版本、大小和签名，生成独立的新房间，导入者回到导出者的位置，其他队员用新链接和原昵称归队。旧房间仍按原计时清理。下载文件可以在旧房间过期后继续使用。

首次导出时服务会在 `FOG_WORLDS` 中创建 32 字节的隐藏文件 `.fogbell-archive.key`，权限为 `0600`。**备份和迁移必须包含这把密钥**。房间过期不会清理它。密钥丢失或更换会导致之前导出的文件无法验证。不要把它放进静态资源、镜像、代码仓库或对外日志。部署新版本时，客户端和房间服务一起更新，旧标签页需刷新后再加入小队。

### 服务端备份

下面的操作会短暂中断小队连接。选空闲时间执行。模板启用了 `DynamicUser` 和 `StateDirectory`，备份时跟随系统维护的目录链接，保留原文件的修改时间。

```bash
sudo install -d -m 0700 /var/backups/fogbell
backup="/var/backups/fogbell/$(date -u +%Y%m%dT%H%M%SZ)"
sudo systemctl stop fogbell-team
sudo cp -a /var/lib/fogbell-team/. "$backup/"
sudo systemctl start fogbell-team
sudo systemctl is-active fogbell-team
printf '备份位置 %s\n' "$backup"
```

恢复前再给当前世界做一次备份。将下面的 `restore` 改成实际备份目录。此操作会替换备份中同名的文件，包括隐藏密钥，保留其他房间。跨主机恢复时先确认要沿用的密钥。若目标机器已经有另一把密钥，替换后原来由目标机器签发的文件将无法导入。重启后，服务用存档的最后修改时间还原剩余时长。保留原时间的备份若已过期，会在启动时被清理。请始终将原备份放在存档目录之外。

```bash
restore=/var/backups/fogbell/20261201T120000Z
sudo test -d "$restore" && sudo systemctl stop fogbell-team &&
  sudo cp -a "$restore/." /var/lib/fogbell-team/
sudo systemctl start fogbell-team
curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:8786/health
```

最后用原房间码和原昵称进入仍在有效期内的房间，核对人物、行囊和建筑。新建测试房无法证明旧存档已恢复。有历史导出文件时，再用一份专用测试存档验证跨重启导入。

## 排查问题

| 现象 | 检查方法 |
| --- | --- |
| 首页出现 404 或 500 | 确认 `/opt/fogbell/current/moth/index.html` 存在，Nginx 能遍历父目录，路由配置位于目标域名的 HTTPS 块中 |
| 页面卡在渡海画面 | 检查 `/qiusheng/moth/js/load.js`、`/qiusheng/moth/art/entry/keeper.webp` 的状态和内容类型，确认没有将资源路径重写为 HTML |
| 页面能玩但房间连不上 | 查看浏览器网络面板内的 `/qiusheng/team`，正常升级状态为 101。403 时核对页面 Origin、连接频率和服务器容量，502 时检查本机 8786 和房间服务 |
| `systemd` 返回 203/EXEC | 检查 Node 链接、执行权限和 `ProtectHome`，确保 Node 没放在私有家目录下 |
| 换浏览器后进不了满员房间 | 用相同房间码和原昵称加入，注意字母大小写。如果旧版房间有两个同名角色，需用对应的原浏览器归队 |
| 同一成员被顶下线 | 检查两台设备是否用了相同昵称或同一份归队凭证。不同玩家请使用不同昵称 |

```bash
sudo systemctl status fogbell-team --no-pager
sudo journalctl -u fogbell-team -n 50 --no-pager
curl -fsS http://127.0.0.1:8786/health
sudo nginx -t
```
