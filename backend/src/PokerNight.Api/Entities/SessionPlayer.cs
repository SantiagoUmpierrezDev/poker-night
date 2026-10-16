using Microsoft.EntityFrameworkCore;

namespace PokerNight.Api.Entities;

public class SessionPlayer
{
    public Guid Id {get; set;}

    public Guid SessionId {get; set;}
    public Session Session {get; set;} = null!;

    public Guid PlayerId {get; set;}
    public Player Player {get; set;} = null!;

    [Precision(12, 2)]        
    public decimal? CashOutAmount {get; set;}

    [Precision(12, 2)]        
    public decimal Adjustment {get; set;}

    public List<BuyIn> BuyIns { get; set; } = [];
}
