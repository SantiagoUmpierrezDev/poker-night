using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using PokerNight.Api.Contracts;
using PokerNight.Api.Services;

namespace PokerNight.Api.Controllers;

[ApiController]
[Route("api/groups")]
public class GroupsController(GroupService service) : ControllerBase
{
    [HttpPost]
    [EnableRateLimiting("group-create")]
    public async Task<ActionResult<GroupResponse>> CreateGroup(CreateGroupRequest request)
    {
        var group = await service.CreateGroupAsync(request);
        return CreatedAtAction(nameof(GetGroup), new { id = group.Id }, group);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<GroupResponse>> GetGroup(Guid id)
    {
        return Ok(await service.GetGroupAsync(id));
    }

    [HttpPatch("{id:guid}")]
    public async Task<ActionResult<GroupResponse>> RenameGroup(Guid id, RenameGroupRequest request)
        => Ok(await service.RenameGroupAsync(id, request.Name));

    [HttpGet("{id:guid}/stats")]
    public async Task<ActionResult<IReadOnlyList<CurrencyStatsResponse>>> GetStats(Guid id)
        => Ok(await service.GetStatsAsync(id));
}
