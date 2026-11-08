using Microsoft.AspNetCore.Mvc;
using PokerNight.Api.Contracts;
using PokerNight.Api.Services;

namespace PokerNight.Api.Controllers;

[ApiController]
[Route("api/groups")]
public class GroupsController(GroupService service) : ControllerBase
{
    [HttpPost]
    public async Task<ActionResult<GroupResponse>> CreateGroup(CreateGroupRequest request)
    {
        var group = await service.CreateGroupAsync(request);
        return CreatedAtAction(nameof(GetGroup), new { id = group.Id }, group);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<GroupResponse>> GetGroup(Guid id)
    {
        var group = await service.GetGroupAsync(id);
        return group is null ? NotFound() : Ok(group);
    }
}