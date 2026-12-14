#!/bin/sh
set -eu
printf 'Email: '
read -r email
printf 'Name: '
read -r name
printf 'Password (8-128 characters): '
trap 'stty echo' EXIT
stty -echo
read -r password
stty echo
printf '\n'
printf '%s\n%s\n%s\n' "$email" "$name" "$password" | node --input-type=module -e '
import {readFileSync} from "node:fs"
const [email,name,password]=readFileSync(0,"utf8").split("\n")
const response=await fetch("http://127.0.0.1:8787/register",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,name,password})})
if(!response.ok){console.error("Registration failed:",response.status);process.exit(1)}
const {session}=await response.json()
await fetch("http://127.0.0.1:8787/logout",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session},body:"{}"})
console.log("Account created.")
'
