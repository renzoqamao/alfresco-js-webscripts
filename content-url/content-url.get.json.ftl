{
  "entry": {
    "contentUrl": <#if entry.contentUrl??>"${entry.contentUrl?json_string}"<#else>null</#if>,
    "filePath": <#if entry.filePath??>"${entry.filePath?json_string}"<#else>null</#if>,
    "mimetype": <#if entry.mimetype??>"${entry.mimetype?json_string}"<#else>null</#if>,
    "size": <#if entry.size??>${entry.size}<#else>null</#if>
  }
}
