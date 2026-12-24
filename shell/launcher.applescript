-- Opens Antigravity with the Snowcat interface. If it already runs without it, offers a restart.
on isRunning(pattern)
	return (do shell script "pgrep -f " & quoted form of pattern & " >/dev/null && echo yes || echo no") is "yes"
end isRunning

set binary to "/Applications/Antigravity.app/Contents/MacOS/Antigravity"
if isRunning("^" & binary & " --remote-debugging-pipe") then
	tell application "Antigravity" to activate
	return
end if
if isRunning("^" & binary & "( |$)") then
	display dialog "Antigravity is open without Snowcat. Restart it? Running agents will stop." buttons {"Cancel", "Restart"} default button 2 cancel button 1
	tell application "Antigravity" to quit
	repeat 60 times
		if not isRunning("^" & binary & "( |$)") then exit repeat
		delay 0.5
	end repeat
	if isRunning("^" & binary & "( |$)") then
		display alert "Antigravity did not close. Quit it yourself, then open Snowcat again."
		return
	end if
end if
-- A downloaded update replaces the app right after it quits: never start it halfway.
set updater to "ShipIt com.google.antigravity.ShipIt"
repeat 180 times
	if not isRunning(updater) then exit repeat
	delay 0.5
end repeat
if isRunning(updater) then
	display alert "Antigravity is still updating. Open Snowcat again in a minute."
	return
end if
set node to __NODE__
set launchFile to __LAUNCH__
if (do shell script "test -x " & quoted form of node & " -a -f " & quoted form of launchFile & " && echo yes || echo no") is "no" then
	display alert "Node.js or the Snowcat files have moved. Run install.mjs again."
	return
end if
do shell script "mkdir -p \"$HOME/Library/Logs\"; nohup " & quoted form of node & " " & quoted form of launchFile & " >\"$HOME/Library/Logs/antigravity-snowcat.log\" 2>&1 </dev/null &"
