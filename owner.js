import {DatabaseSync} from 'node:sqlite'
import {randomBytes} from 'node:crypto'
import {mkdirSync} from 'node:fs'
import {schema,hash} from './wallet.js'

const dir=process.env.DATA_DIR||'store'
mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(dir+'/chat.sqlite')
schema(db)
const code=randomBytes(16).toString('hex')
const replace=process.argv.includes('--replace')
const result=db.prepare('UPDATE authority SET code=?,expires=? WHERE owner IS NULL OR ?=1').run(hash(code),Date.now()+600000,Number(replace))
db.close()
if(!result.changes){
  console.error('Владелец уже назначен. Для переноса прав на новый профиль используйте npm run owner -- --replace.')
  process.exitCode=1
}else console.log('Одноразовый код владельца на 10 минут. Введите его только в своём приложении Giftgram.\n'+code)
