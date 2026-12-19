using Microsoft.AspNetCore.Mvc;
using PokerNight.Api.Contracts;
using PokerNight.Api.Services;

namespace PokerNight.Api.Controllers;

[ApiController]
[Route("api/sessions")]
public class SessionsController(SessionService service) : ControllerBase
{
    [HttpPost("~/api/groups/{groupId:guid}/sessions")]
    public async Task<ActionResult<SessionResponse>> StartSession(Guid groupId, StartSessionRequest request)
    {
        var session = await service.StartSessionAsync(groupId, request);
        return CreatedAtAction(nameof(GetSession), new { id = session.Id }, session);
    }

    [HttpGet("~/api/groups/{groupId:guid}/sessions")]
    public async Task<ActionResult<IReadOnlyList<SessionSummaryResponse>>> GetGroupSessions(Guid groupId)
        => Ok(await service.GetGroupSessionsAsync(groupId));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<SessionResponse>> GetSession(Guid id)
        => Ok(await service.GetSessionAsync(id));

    [HttpPost("{id:guid}/players")]
    public async Task<ActionResult<SessionResponse>> AddPlayer(Guid id, AddSessionPlayerRequest request)
        => Ok(await service.AddPlayerAsync(id, request.PlayerId!.Value));

    [HttpDelete("{id:guid}/players/{playerId:guid}")]
    public async Task<ActionResult<SessionResponse>> RemovePlayer(Guid id, Guid playerId)
        => Ok(await service.RemovePlayerAsync(id, playerId));

    [HttpPost("{id:guid}/players/{playerId:guid}/refills")]
    public async Task<ActionResult<SessionResponse>> AddRefill(Guid id, Guid playerId)
        => Ok(await service.AddRefillAsync(id, playerId));

    [HttpPost("{id:guid}/buy-ins/{buyInId:guid}/void")]
    public async Task<ActionResult<SessionResponse>> VoidBuyIn(Guid id, Guid buyInId)
        => Ok(await service.VoidBuyInAsync(id, buyInId));

    [HttpPut("{id:guid}/cash-outs")]
    public async Task<ActionResult<SessionResponse>> SetCashOuts(Guid id, SetCashOutsRequest request)
        => Ok(await service.SetCashOutsAsync(id, request));

    [HttpPost("{id:guid}/settle")]
    public async Task<ActionResult<SessionResponse>> Settle(Guid id, SettleRequest request)
        => Ok(await service.SettleAsync(id, request));

    [HttpPut("{id:guid}/transfers/{transferId:guid}/paid")]
    public async Task<ActionResult<SessionResponse>> SetTransferPaid(Guid id, Guid transferId, SetTransferPaidRequest request)
        => Ok(await service.SetTransferPaidAsync(id, transferId, request.Paid!.Value));

    [HttpPost("{id:guid}/close")]
    public async Task<ActionResult<SessionResponse>> Close(Guid id)
        => Ok(await service.CloseAsync(id));

    [HttpPost("{id:guid}/reopen")]
    public async Task<ActionResult<SessionResponse>> Reopen(Guid id)
        => Ok(await service.ReopenAsync(id));

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        await service.DeleteAsync(id);
        return NoContent();
    }
}
