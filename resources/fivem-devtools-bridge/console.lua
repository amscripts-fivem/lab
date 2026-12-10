CreateThread(function()
  Wait(0)

  local history = GetConsoleBuffer()
  if history and #history > 0 then
    TriggerEvent('fivem-devtools:console', 'history', history)
  end

  RegisterConsoleListener(function(channel, message)
    TriggerEvent('fivem-devtools:console', channel, message)
  end)
end)
