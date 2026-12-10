fx_version 'cerulean'
game 'gta5'

author 'FiveM DevTools'
description 'Private FXServer bridge for FiveM DevTools MCP'
version '0.1.0'

node_version '22'
ui_page 'web/index.html'
files { 'web/index.html', 'web/client.js' }
client_script 'client.lua'
server_scripts {
  'console.lua',
  'dist/server.js'
}
