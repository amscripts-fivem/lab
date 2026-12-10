RegisterNetEvent('fivem-devtools:session', function(session)
  SendNUIMessage({ type = 'session', session = session })
end)

RegisterNUICallback('ready', function(_, respond)
  TriggerServerEvent('fivem-devtools:registerClient')
  respond({ ok = true })
end)
