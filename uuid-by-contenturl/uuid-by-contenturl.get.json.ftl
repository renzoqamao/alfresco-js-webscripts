{
  "file": "${file?json_string}",
  "count": ${count},
  "entries": [
  <#list entries as e>
    {
      "nodeId": "${e.nodeId}",
      "uuid": "${e.uuid}",
      "storeId": "${e.storeId}",
      "contentUrl": "${e.contentUrl?json_string}"
    }<#if e_has_next>,</#if>
  </#list>
  ]
}
