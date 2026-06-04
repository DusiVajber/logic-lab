import React from 'react'
// @ts-ignore: allow missing type declarations for react-dom in this environment
import ReactDOM from 'react-dom'
import LogicLab from './LogicLab.jsx'
// @ts-ignore: side-effect import of CSS module without type declarations
import './index.css'

ReactDOM.render(
  <React.StrictMode>
    <LogicLab />
  </React.StrictMode>,
  document.getElementById('root')
);